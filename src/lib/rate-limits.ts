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
 * The person sees `message`, then how long to wait. Call it before the work it protects.
 * Counting afterwards would let many attempts sent at the same moment all through.
 *
 * `amount` counts several at once, such as photos. When they don't all fit, none count.
 */
export async function countAttempt(
  key: string,
  {
    max,
    minutes,
    message,
    amount = 1,
  }: { max: number; minutes: number; message: string; amount?: number },
): Promise<void> {
  const { count, expiresAt } = await add(key, minutes, amount);
  if (count <= max) return;
  if (amount > 1) await uncountAttempt(key, amount);

  const wait = Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 60_000));
  const hours = Math.ceil(wait / 60);
  const time =
    wait > 90 ? `${hours} hours` : `${wait} ${wait === 1 ? "minute" : "minutes"}`;
  throw new AppError("TOO_MANY_REQUESTS", `${message} Please try again in ${time}.`);
}

export async function clearAttempts(key: string): Promise<void> {
  await rateLimits().deleteOne({ key });
}

/** Takes back counted attempts, such as for limits that should count only failures. */
export async function uncountAttempt(key: string, amount = 1): Promise<void> {
  await rateLimits().updateOne(
    { key, count: { $gte: amount } },
    { $inc: { count: -amount } },
  );
}

async function add(
  key: string,
  minutes: number,
  amount: number,
  retry = true,
): Promise<RateLimit> {
  const now = new Date();
  // MongoDB deletes old records about once a minute, so check the time as well.
  const active = { $gt: ["$expiresAt", now] };
  try {
    const record = await rateLimits().findOneAndUpdate(
      { key },
      [
        {
          $set: {
            count: { $cond: [active, { $add: ["$count", amount] }, amount] },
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
    if (collided && retry) return add(key, minutes, amount, false);
    throw error;
  }
}
