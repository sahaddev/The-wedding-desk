"use server";

import { refresh } from "next/cache";
import { objectId } from "@/lib/ids";
import { AppError, type Result, toResult } from "@/lib/result";
import { parseInput } from "@/lib/validation";
import { getCurrentUser } from "@/modules/auth/current-user";
import type { User } from "@/modules/auth/accounts";
import {
  createWedding,
  getWedding,
  updateWedding,
  type Wedding,
} from "@/modules/weddings/weddings";

export async function createWeddingAction(
  input: unknown,
): Promise<Result<{ weddingId: string }>> {
  return toResult(async () => {
    const user = await loggedInUser();
    return createWedding(user.id, input);
  });
}

export async function updateWeddingAction(
  weddingId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return toResult(async () => {
    const user = await loggedInUser();
    await updateWedding(user.id, parseInput(objectId, weddingId), input);
    refresh(); // so the Back button doesn't show the details from before
  });
}

/** What is saved now, for an edit form that someone else's change has overtaken. */
export async function getLatestWeddingAction(
  weddingId: unknown,
): Promise<Result<Wedding>> {
  return toResult(async () => {
    const user = await loggedInUser();
    const wedding = await getWedding(user.id, parseInput(objectId, weddingId));
    refresh(); // the pages kept for the Back button are out of date too
    return wedding;
  });
}

async function loggedInUser(): Promise<User> {
  const user = await getCurrentUser();
  if (user) return user;
  throw new AppError("NOT_LOGGED_IN", "Your login has ended. Please log in again.");
}
