import "server-only";
import { MongoServerError, type ObjectId, type WithId } from "mongodb";
import { z } from "zod";
import {
  CATEGORY_LENGTH,
  type CategoryChoices,
  listCategories,
  spellCategory,
  toCategoryChoices,
} from "@/lib/categories";
import { objectId } from "@/lib/ids";
import { MOST_PAISE, TOO_MUCH } from "@/lib/money";
import { nameKey } from "@/lib/name-key";
import { requirePermission } from "@/lib/permissions";
import { AppError } from "@/lib/result";
import { optionalText, paise, parseInput, paymentDay, text } from "@/lib/validation";
import { listVendorCategories } from "@/modules/vendors/records";
import { readSharedDetails } from "@/modules/weddings/weddings";
import { type ExpenseRecord, expenses, listExpenseCategories } from "./records";
import { addUp, type Expense, type ExpenseDetails } from "./types";

const expenseDetails = (date: z.ZodType<string>) =>
  z.object({
    amountPaise: z.number("Enter a valid amount").max(MOST_PAISE, TOO_MUCH).pipe(paise),
    category: text(CATEGORY_LENGTH),
    date,
    note: optionalText(300),
  });

// What a form started from. It is only ever compared with what is saved.
const openedExpense = z.object({
  opened: z.object({
    amountPaise: z.number(),
    category: z.string(),
    date: z.string(),
    note: z.string().nullable(),
  }),
});

const isSame = (one: ExpenseDetails, other: ExpenseDetails) =>
  one.amountPaise === other.amountPaise &&
  one.category === other.category &&
  one.date === other.date &&
  one.note === other.note;

const notFound = () =>
  new AppError("NOT_FOUND", "We couldn’t find that expense. It may have been deleted.");

/** Every expense of a wedding, the latest payment first. Never for managers. */
export async function getExpenses(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<Expense[]> {
  const access = await requirePermission(userId, weddingId, "expenses");
  const records = await expenses()
    .find({ weddingId: access.weddingId })
    .sort({ date: -1, createdAt: -1 })
    .toArray();
  return records.map(toExpense);
}

export type ExpenseSummary = { totalPaise: number; payments: number };

/** The total for the dashboard. Never for managers. */
export async function getExpenseSummary(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<ExpenseSummary> {
  const all = await getExpenses(userId, weddingId);
  return { totalPaise: addUp(all), payments: all.length };
}

/** The choices on the expense form. */
export async function getExpenseChoices(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<CategoryChoices> {
  const access = await requirePermission(userId, weddingId, "expenses");
  return toCategoryChoices(await readUsedCategories(access.weddingId));
}

export async function getExpense(
  userId: ObjectId,
  weddingId: ObjectId,
  expenseId: ObjectId,
): Promise<Expense> {
  const access = await requirePermission(userId, weddingId, "expenses");
  const record = await expenses().findOne({
    _id: expenseId,
    weddingId: access.weddingId,
  });
  if (!record) throw notFound();
  return toExpense(record);
}

/**
 * Adds an expense. If the wedding already has the same payment, nothing is saved and
 * `isRepeat` is true, unless `again` says that the person was asked.
 */
export async function createExpense(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<{ expenseId: string; isRepeat: boolean }> {
  const access = await requirePermission(userId, weddingId, "expenses");
  // Chosen by the browser, so sending the same form again can't count a payment twice.
  const { expenseId, again } = parseInput(
    z.object({ expenseId: objectId, again: z.boolean().default(false) }),
    input,
  );
  const { timeZone } = await readSharedDetails(access.weddingId);
  const details = await readDetails(access.weddingId, paymentDay(timeZone), input);
  if (!again && (await hasSamePayment(access.weddingId, expenseId, details))) {
    return { expenseId: expenseId.toHexString(), isRepeat: true };
  }
  const now = new Date();
  try {
    await expenses().insertOne({
      _id: expenseId,
      weddingId: access.weddingId,
      ...details,
      createdBy: access.userId,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
    const saved = await expenses().findOne({
      _id: expenseId,
      weddingId: access.weddingId,
    });
    if (!saved) {
      throw new AppError("CONFLICT", "We couldn’t add the expense. Please try again.");
    }
    if (!isSame(saved, details)) {
      throw new AppError(
        "INVALID_INPUT",
        "This expense was already added. To change it, close this and open it from the list.",
      );
    }
  }
  return { expenseId: expenseId.toHexString(), isRepeat: false };
}

/**
 * Saves an expense's details. `opened` holds the ones the form started from. If someone
 * else has changed them since, nothing is saved and this throws `CONFLICT`.
 */
export async function updateExpense(
  userId: ObjectId,
  weddingId: ObjectId,
  expenseId: ObjectId,
  input: unknown,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "expenses");
  const { opened } = parseInput(openedExpense, input);
  const { timeZone } = await readSharedDetails(access.weddingId);
  const date = paymentDay(timeZone, opened.date);
  const details = await readDetails(access.weddingId, date, input, expenseId);
  const mine = { _id: expenseId, weddingId: access.weddingId };
  const { matchedCount } = await expenses().updateOne(
    { ...mine, ...opened },
    { $set: { ...details, updatedAt: new Date() } },
  );
  if (matchedCount > 0) return;

  const saved = await expenses().findOne(mine);
  if (!saved) throw notFound();
  if (isSame(saved, details)) return; // the same form arrived twice
  throw new AppError("CONFLICT", "Someone else changed this expense. Nothing was saved.");
}

export async function deleteExpense(
  userId: ObjectId,
  weddingId: ObjectId,
  expenseId: ObjectId,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "expenses");
  await expenses().deleteOne({ _id: expenseId, weddingId: access.weddingId });
}

/** Another expense with the same amount, category, date and note. */
async function hasSamePayment(
  weddingId: ObjectId,
  expenseId: ObjectId,
  { amountPaise, category, date, note }: ExpenseDetails,
): Promise<boolean> {
  const similar = await expenses()
    .find({ weddingId, _id: { $ne: expenseId }, amountPaise, category, date })
    .toArray();
  return similar.some((other) => nameKey(other.note ?? "") === nameKey(note ?? ""));
}

async function readUsedCategories(
  weddingId: ObjectId,
  exceptExpense?: ObjectId,
): Promise<string[]> {
  const used = await Promise.all([
    listExpenseCategories(weddingId, exceptExpense),
    listVendorCategories(weddingId),
  ]);
  return used.flat();
}

async function readDetails(
  weddingId: ObjectId,
  date: z.ZodType<string>,
  input: unknown,
  expenseId?: ObjectId,
): Promise<ExpenseDetails> {
  const details = parseInput(expenseDetails(date), input);
  // A saved expense's own spelling doesn't count, so its capitals can be corrected.
  const categories = listCategories(await readUsedCategories(weddingId, expenseId));
  return { ...details, category: spellCategory(details.category, categories) };
}

const toExpense = (record: WithId<ExpenseRecord>): Expense => ({
  id: record._id.toHexString(),
  amountPaise: record.amountPaise,
  category: record.category,
  date: record.date,
  note: record.note,
});
