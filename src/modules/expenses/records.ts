import "server-only";
import type { ObjectId } from "mongodb";
import { getCollection } from "@/lib/db/client";
import type { ExpenseDetails } from "./types";

export type ExpenseRecord = ExpenseDetails & {
  weddingId: ObjectId;
  createdBy: ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const expenses = () => getCollection<ExpenseRecord>("expenses");

/**
 * The category of each of this wedding's expenses, except one. For the vendors module too, but only for
 * people who may see expenses: a category's name can say what was paid for.
 */
export async function listExpenseCategories(
  weddingId: ObjectId,
  except?: ObjectId,
): Promise<string[]> {
  const records = await expenses()
    .find(except ? { weddingId, _id: { $ne: except } } : { weddingId }, {
      projection: { category: 1 },
    })
    .toArray();
  return records.map(({ category }) => category);
}
