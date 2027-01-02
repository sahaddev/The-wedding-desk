"use client";

import Link from "next/link";
import { useState } from "react";
import { SaveErrorBanner } from "@/app/(auth)/form-parts";
import { cardClass } from "@/app/_home/ui";
import type { CategoryChoices } from "@/lib/categories";
import { formatMonth, formatShortDay } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { nameKey } from "@/lib/name-key";
import type { TimeZone } from "@/lib/time-zones";
import {
  addUp,
  type CategoryTotal,
  type Expense,
  groupByMonth,
  totalByCategory,
} from "@/modules/expenses/types";
import { addButtonClass, EmptyList } from "../empty-list";
import { Icon } from "../icons";
import { useRecordPanel } from "../use-record-panel";
import { ExpensePanel } from "./expense-panel";

type Props = {
  weddingId: string;
  /** The latest payment first. */
  expenses: Expense[];
  choices: CategoryChoices;
  /** Where the wedding is. */
  timeZone: TimeZone;
};

/** The totals and the payments, with the panel that adds or edits one. */
export function ExpenseBoard({ weddingId, expenses, choices, timeZone }: Props) {
  const [chosen, setChosen] = useState("");
  const [news, setNews] = useState("");
  const page = `/weddings/${weddingId}/expenses`;
  const panel = useRecordPanel(page, "expense", expenses);

  const totals = totalByCategory(expenses);
  // The last payment of the chosen category can go. Everything shows again then.
  const filter = totals.some(({ category }) => nameKey(category) === chosen)
    ? chosen
    : "";
  const shown = expenses.filter(
    ({ category }) => !filter || nameKey(category) === filter,
  );
  const isEmpty = expenses.length === 0;

  const addButton = (
    <Link {...panel.linkTo("new")} className={addButtonClass}>
      <Icon name="add" className="size-4.5" />
      Add expense
    </Link>
  );

  return (
    <>
      <div className="flex items-start justify-between gap-5">
        <div>
          <h1 className="text-heading font-serif text-[32px] leading-10 lg:text-[44px] lg:leading-[52px]">
            Expenses
          </h1>
          <p className="text-muted mt-1">What you&apos;ve paid so far.</p>
        </div>
        {!isEmpty && <div className="max-md:hidden">{addButton}</div>}
      </div>
      <p role="status" className="sr-only">
        {news}
      </p>

      {panel.isMissing && (
        <div className="mt-5 -mb-2">
          <SaveErrorBanner
            error={{
              code: "NOT_FOUND",
              message: "We couldn’t find that expense. It may have been deleted.",
            }}
          />
        </div>
      )}

      {isEmpty ? (
        <EmptyList
          icon="expenses"
          title="No expenses yet"
          text="Add your first payment to see your total."
        >
          {addButton}
        </EmptyList>
      ) : (
        <>
          <div className="mt-6 grid gap-4 md:gap-6 lg:mt-8 lg:grid-cols-[2fr_3fr]">
            <Total paise={addUp(expenses)} payments={expenses.length} />
            <ByCategory
              totals={totals}
              chosen={filter}
              onChoose={(key) => setChosen(key === filter ? "" : key)}
            />
          </div>

          <div className="relative mt-6 md:w-fit lg:mt-8">
            <select
              aria-label="Show payments for"
              value={filter}
              onChange={(event) => setChosen(event.target.value)}
              className="bg-card border-line text-body hover:border-heading focus-visible:outline-main h-11 w-full appearance-none truncate rounded-lg border pr-10 pl-3.5 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 md:max-w-72"
            >
              <option value="">All categories</option>
              {totals.map(({ category }) => (
                <option key={category} value={nameKey(category)}>
                  {category}
                </option>
              ))}
            </select>
            <Icon
              name="down"
              className="text-muted pointer-events-none absolute inset-y-0 right-3 my-auto size-4"
            />
          </div>

          <div className="mt-6 space-y-7">
            {groupByMonth(shown).map(({ month, expenses: inMonth }) => (
              <section key={month} aria-labelledby={`month-${month}`}>
                <div className="flex items-baseline justify-between gap-4 px-1">
                  <h2
                    id={`month-${month}`}
                    className="text-heading font-serif text-xl leading-7 md:text-2xl md:leading-8"
                  >
                    {formatMonth(`${month}-01`)}
                  </h2>
                  <p className="text-muted text-[15px]">{formatPaise(addUp(inMonth))}</p>
                </div>
                <ul className={`${cardClass} divide-line/60 mt-3 divide-y`}>
                  {inMonth.map((expense) => (
                    <ExpenseRow
                      key={expense.id}
                      expense={expense}
                      link={panel.linkTo(expense.id)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <p className="text-muted mt-8 text-sm max-md:text-center">
            Managers can&apos;t see expenses.
          </p>
          <div className="bg-page sticky bottom-0 z-5 mt-4 py-3 md:hidden">
            {addButton}
          </div>
        </>
      )}

      {panel.isOpen && (
        <ExpensePanel
          key={panel.asked}
          weddingId={weddingId}
          saved={panel.record}
          choices={choices}
          timeZone={timeZone}
          page={page}
          onClose={panel.close}
          onDone={(message) => {
            setNews(message);
            // A new payment must not be hidden by a filter chosen earlier.
            if (!panel.record) setChosen("");
            panel.finish();
          }}
        />
      )}
    </>
  );
}

function Total({ paise, payments }: { paise: number; payments: number }) {
  const total = formatPaise(paise);
  return (
    <section
      className={`${cardClass} flex gap-3 p-5 max-lg:flex-wrap max-lg:items-end max-lg:justify-between md:p-8 lg:flex-col`}
    >
      <div>
        <h2 className="text-body text-[15px] font-semibold">Total spent</h2>
        <p
          className={`text-heading mt-2 font-serif wrap-anywhere ${total.length > 11 ? "text-[28px] leading-9" : "text-[36px] leading-11 lg:text-[44px] lg:leading-[52px]"}`}
        >
          {total}
        </p>
      </div>
      <p className="text-muted lg:border-line/60 lg:mt-auto lg:border-t lg:pt-5">
        {payments === 1 ? "1 payment" : `${payments} payments`}
      </p>
    </section>
  );
}

// The largest first, as in the design. The colours have no meaning of their own.
const BAR_COLOURS = ["bg-main", "bg-main", "bg-bronze", "bg-gold", "bg-mint"];

function ByCategory({
  totals,
  chosen,
  onChoose,
}: {
  totals: CategoryTotal[];
  chosen: string;
  onChoose: (key: string) => void;
}) {
  const largest = totals[0]!.amountPaise;
  return (
    <section className={`${cardClass} p-5 md:p-8`}>
      <h2 className="text-heading text-lg font-semibold">By category</h2>
      <ul className="-mx-2 mt-2">
        {totals.map(({ category, amountPaise }, index) => {
          const key = nameKey(category);
          return (
            <li key={key}>
              <button
                type="button"
                aria-pressed={key === chosen}
                onClick={() => onChoose(key)}
                className={`focus-visible:outline-main block w-full rounded-lg px-2 py-2 text-left transition-colors focus-visible:outline-2 ${key === chosen ? "bg-chip" : "hover:bg-section"}`}
              >
                <span className="flex items-baseline justify-between gap-4 text-[15px] leading-6">
                  <span className="min-w-0 wrap-anywhere">{category}</span>
                  <span className="text-heading font-semibold">
                    {formatPaise(amountPaise)}
                  </span>
                </span>
                <span className="bg-chip mt-1 block h-1.5 overflow-hidden rounded-full">
                  <span
                    className={`block h-full min-w-1.5 rounded-full ${BAR_COLOURS[index] ?? "bg-mint"}`}
                    style={{ width: `${(amountPaise / largest) * 100}%` }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ExpenseRow({
  expense: { category, amountPaise, date, note },
  link,
}: {
  expense: Expense;
  link: ReturnType<ReturnType<typeof useRecordPanel>["linkTo"]>;
}) {
  const [month, day] = formatShortDay(date);
  return (
    <li className="hover:bg-section/60 relative flex items-start gap-4 px-4 py-4 transition-colors first:rounded-t-xl last:rounded-b-xl md:items-center md:px-6">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 md:flex-nowrap md:gap-x-4">
        <span className="text-muted text-[15px] whitespace-nowrap md:w-20 md:shrink-0">
          {day} {month}
        </span>
        <span className="md:w-44 md:shrink-0">
          <span className="bg-section border-line text-muted inline-block max-w-full rounded-full border px-2.5 text-sm leading-6 wrap-anywhere">
            {category}
          </span>
        </span>
        <span
          className={`min-w-0 wrap-anywhere max-md:w-full ${note ? "text-body" : "text-placeholder max-md:hidden"}`}
        >
          {note ?? "No note"}
        </span>
      </div>
      <Link
        {...link}
        className="text-heading focus-visible:after:outline-main font-semibold whitespace-nowrap outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2"
      >
        <span className="sr-only">
          Edit {category}, {day} {month},{" "}
        </span>
        {formatPaise(amountPaise)}
      </Link>
    </li>
  );
}
