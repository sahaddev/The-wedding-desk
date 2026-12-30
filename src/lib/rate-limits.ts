import "server-only";
import { MongoServerError } from "mongodb";
import { getCollection } from "./db/client";
import { AppError } from "./result";

type RateLimit = { key: string; count: number; expiresAt: Date };

const rateLimits = () => getCollection<RateLimit>("rateLimits");

/**
 * Counts one attempt, and throws `TOO_MANY_REQUESTS` once `max` have been used. The
 * time runs from the first attempt, so trying again while blocked doesn't extend it.
 *
 * The person sees `message`, then how long to wait. Call it before the work it protects. Counting afterwards would let many attempts
 * sent at the same moment all through.
 */
export async function countAttempt(
  key: string,
  { max, minutes, message }: { max: number; minutes: number; message: string },
): Promise<void> {
  const { count, expiresAt } = await addOne(key, minutes);
  if (count <= max) return;

  const wait = Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 60_000));
  const hours = Math.ceil(wait / 60);
  const time =
    wait > 90 ? `${hours} hours` : `${wait} ${wait === 1 ? "minute" : "minutes"}`;
  throw new AppError("TOO_MANY_REQUESTS", `${message} Please try again in ${time}.`);
}

export async function clearAttempts(key: string): Promise<void> {
  await rateLimits().deleteOne({ key });
}

/** Takes back one counted attempt, for limits that should count only failures. */
export async function uncountAttempt(key: string): Promise<void> {
  await rateLimits().updateOne({ key, count: { $gt: 0 } }, { $inc: { count: -1 } });
}

async function addOne(key: string, minutes: number, retry = true): Promise<RateLimit> {
  const now = new Date();
  // MongoDB deletes old records about once a minute, so check the time as well.
  const active = { $gt: ["$expiresAt", now] };
  try {
    const record = await rateLimits().findOneAndUpdate(
      { key },
      [
        {
          $set: {
            count: { $cond: [active, { $add: ["$count", 1] }, 1] },
            expiresAt: {
              $cond: [active, "$expiresAt", new Date(now.getTime() + minutes * 60_000)],
            },
          },
        },
      ],
      { upsert: true, returnDocument: "after" },
    );
    if (!record) throw new Error("The attempt wasn't saved.");
    return record;
  } catch (error) {
    // Two first attempts at the same moment both try to create the record.
    const collided = error instanceof MongoServerError && error.code === 11000;
    if (collided && retry) return addOne(key, minutes, false);
    throw error;
  }
}
