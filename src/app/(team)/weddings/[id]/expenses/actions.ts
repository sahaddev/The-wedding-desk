"use server";

import { objectId } from "@/lib/ids";
import type { Result } from "@/lib/result";
import { parseInput } from "@/lib/validation";
import {
  createExpense,
  deleteExpense,
  getExpense,
  updateExpense,
} from "@/modules/expenses/expenses";
import type { Expense } from "@/modules/expenses/types";
import { asUser, change } from "../action-parts";

export async function createExpenseAction(
  weddingId: unknown,
  input: unknown,
): Promise<Result<{ isRepeat: boolean }>> {
  return change(weddingId, async (userId, wedding) => {
    const { isRepeat } = await createExpense(userId, wedding, input);
    return { isRepeat };
  });
}

export async function updateExpenseAction(
  weddingId: unknown,
  expenseId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) =>
    updateExpense(userId, wedding, parseInput(objectId, expenseId), input),
  );
}

export async function deleteExpenseAction(
  weddingId: unknown,
  expenseId: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) =>
    deleteExpense(userId, wedding, parseInput(objectId, expenseId)),
  );
}

/** What is saved now, for an edit form that someone else's change has overtaken. */
export async function getLatestExpenseAction(
  weddingId: unknown,
  expenseId: unknown,
): Promise<Result<Expense>> {
  return asUser(weddingId, (userId, wedding) =>
    getExpense(userId, wedding, parseInput(objectId, expenseId)),
  );
}
