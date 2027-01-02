import "server-only";
import type { ObjectId } from "mongodb";
import { refresh } from "next/cache";
import { objectId } from "@/lib/ids";
import { AppError, type Result, toResult } from "@/lib/result";
import { parseInput } from "@/lib/validation";
import { getCurrentUser } from "@/modules/auth/current-user";

/** Runs an action for the person who is logged in. */
export async function asUser<T>(
  weddingId: unknown,
  work: (userId: ObjectId, weddingId: ObjectId) => Promise<T>,
): Promise<Result<T>> {
  return toResult(async () => {
    const user = await getCurrentUser();
    if (!user) {
      throw new AppError("NOT_LOGGED_IN", "Your login has ended. Please log in again.");
    }
    return work(user.id, parseInput(objectId, weddingId));
  });
}

/** The same for a change, which also brings the page behind it up to date. */
export async function change<T>(
  weddingId: unknown,
  save: (userId: ObjectId, weddingId: ObjectId) => Promise<T>,
): Promise<Result<T>> {
  const result = await asUser(weddingId, save);
  // Most refusals mean that the page is out of date, such as after someone else's change.
  if (result.ok || result.error.code !== "NOT_LOGGED_IN") refresh();
  return result;
}
