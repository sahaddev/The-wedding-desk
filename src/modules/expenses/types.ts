import { nameKey } from "@/lib/name-key";

/** What the expense form asks. */
export type ExpenseDetails = {
  amountPaise: number;
  category: string;
  /** The day it was paid, like `2026-12-28`. */
  date: string;
  note: string | null;
};

export type Expense = ExpenseDetails & { id: string };

export type CategoryTotal = { category: string; amountPaise: number };

export const addUp = (expenses: Pick<Expense, "amountPaise">[]) =>
  expenses.reduce((total, { amountPaise }) => total + amountPaise, 0);

/** What was paid for each category, the largest first. */
export function totalByCategory(expenses: ExpenseDetails[]): CategoryTotal[] {
  const totals = new Map<string, CategoryTotal>();
  for (const { category, amountPaise } of expenses) {
    const key = nameKey(category);
    const total = totals.get(key) ?? { category, amountPaise: 0 };
    totals.set(key, { ...total, amountPaise: total.amountPaise + amountPaise });
  }
  return [...totals.values()].sort(
    (a, b) => b.amountPaise - a.amountPaise || a.category.localeCompare(b.category),
  );
}

/** Groups expenses by month, like `2026-12`, and keeps their order. */
export function groupByMonth<T extends Pick<Expense, "date">>(
  expenses: T[],
): { month: string; expenses: T[] }[] {
  const months = new Map<string, T[]>();
  for (const expense of expenses) {
    const month = expense.date.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), expense]);
  }
  return [...months].map(([month, inMonth]) => ({ month, expenses: inMonth }));
}
