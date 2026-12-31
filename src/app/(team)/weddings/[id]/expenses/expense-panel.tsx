"use client";

import { useState } from "react";
import { FieldError, FieldLabel, inputClass } from "@/app/(auth)/form-parts";
import { type CategoryChoices, spelledByOthers } from "@/lib/categories";
import { earliestPaymentDay, formatDay, isCalendarDay, todayIn } from "@/lib/dates";
import { formatPaise, MOST_PAISE, paiseToText, readRupees, TOO_MUCH } from "@/lib/money";
import type { Result } from "@/lib/result";
import type { TimeZone } from "@/lib/time-zones";
import type { Expense, ExpenseDetails } from "@/modules/expenses/types";
import { findMistakes, readField } from "../../answers";
import { DateField, describedBy, type FieldProps, TextAreaField } from "../../fields";
import { newId } from "../../new-id";
import { CategoryField } from "../category-field";
import { RecordPanel } from "../record-panel";
import {
  createExpenseAction,
  deleteExpenseAction,
  getLatestExpenseAction,
  updateExpenseAction,
} from "./actions";

const LABELS = {
  amountPaise: "Amount paid",
  category: "Category",
  date: "Date paid",
  note: "Note",
};

/** The amount is in rupees, like `1,25,000`, or as typed while it isn't one. */
type Answers = Record<keyof typeof LABELS, string>;

const toAnswers = ({ amountPaise, category, date, note }: ExpenseDetails): Answers => ({
  amountPaise: paiseToText(amountPaise),
  category,
  date,
  note: note ?? "",
});

const toDetails = ({ amountPaise, note, ...rest }: Answers) => ({
  ...rest,
  amountPaise: readRupees(amountPaise),
  note: note || null,
});

/** `60000` and `₹60,000` are the same amount, so changing one to the other is no edit. */
function tidyAmount(typed: string): string {
  const paise = readRupees(typed);
  // Rounding a very long number would change what the person typed.
  return paise === null || paise > MOST_PAISE ? typed.trim() : paiseToText(paise);
}

const read = (form: HTMLFormElement): Answers => ({
  amountPaise: tidyAmount(readField(form, "amountPaise")),
  category: readField(form, "category"),
  date: readField(form, "date"),
  note: readField(form, "note"),
});

function check(form: HTMLFormElement, answers: Answers) {
  const wrong = findMistakes(form, answers, ["amountPaise", "category", "date"]) ?? {};
  if (!answers.category) wrong.category = "Choose a category";
  if (wrong.date === "Fill this in") wrong.date = "Choose a date";
  const paise = readRupees(answers.amountPaise);
  if (!answers.amountPaise || paise === 0 || /^\s*₹?\s*-/.test(answers.amountPaise)) {
    wrong.amountPaise = "Enter an amount more than ₹0";
  } else if (paise === null) {
    wrong.amountPaise = "Enter the amount in numbers, such as 1,25,000";
  } else if (paise > MOST_PAISE) {
    wrong.amountPaise = TOO_MUCH;
  }
  return Object.keys(wrong).length > 0 ? wrong : null;
}

/** Adds an expense, or edits the `saved` one. */
export function ExpensePanel({
  weddingId,
  saved,
  choices,
  timeZone,
  page,
  onClose,
  onDone,
}: {
  weddingId: string;
  saved?: Expense;
  choices: CategoryChoices;
  /** Where the wedding is. */
  timeZone: TimeZone;
  page: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [expenseId] = useState(newId);
  // Not worked out with the page, which can stay open past midnight.
  const [today] = useState(() => todayIn(timeZone));
  const [first] = useState<Answers>(() =>
    saved ? toAnswers(saved) : { amountPaise: "", category: "", date: today, note: "" },
  );
  return (
    <RecordPanel
      subject="expense"
      labels={LABELS}
      first={first}
      read={read}
      check={check}
      add={async (answers, again) => {
        const details = { ...toDetails(answers), expenseId, again };
        const result = await createExpenseAction(weddingId, details);
        if (!result.ok || !result.data.isRepeat) return result;
        const what = `₹${answers.amountPaise} for ${answers.category} on ${formatDay(answers.date)}`;
        const note = answers.note ? "with the same note" : "without a note";
        return {
          ok: true,
          data: { alreadyThere: `${what} is already in the list, ${note}.` },
        };
      }}
      saved={
        saved && {
          save: (answers, opened) =>
            updateExpenseAction(weddingId, saved.id, {
              ...toDetails(answers),
              opened: toDetails(opened),
            }),
          readLatest: async (): Promise<Result<Answers>> => {
            const latest = await getLatestExpenseAction(weddingId, saved.id);
            return latest.ok ? { ok: true, data: toAnswers(latest.data) } : latest;
          },
          deletion: {
            remove: () => deleteExpenseAction(weddingId, saved.id),
            summary: `${formatPaise(saved.amountPaise)} for ${saved.category}, paid on ${formatDay(saved.date)}.`,
          },
        }
      }
      spell={(name, value) => {
        if (name === "amountPaise") return `₹${value}`;
        return name === "date" && isCalendarDay(value) ? formatDay(value) : value;
      }}
      page={page}
      onClose={onClose}
      onDone={onDone}
    >
      {(field, pick) => (
        <>
          <AmountField {...field("amountPaise")} />
          <CategoryField
            {...field("category")}
            categories={choices.categories}
            spelledByOthers={spelledByOthers(choices, saved?.category)}
            onPick={(category) => pick("category", category)}
          />
          <DateField
            {...field("date")}
            today={today}
            min={earliestPaymentDay(today)}
            max={today}
          />
          <TextAreaField
            {...field("note")}
            rows={2}
            placeholder="Such as: Advance for the mandap"
          />
        </>
      )}
    </RecordPanel>
  );
}

/** Commas appear when the person leaves the field, so typing is never disturbed. */
function AmountField({ label, ...field }: FieldProps & { label: string }) {
  const { name, edited, error } = field;
  const [value, setValue] = useState(field.initial);
  return (
    <div>
      <FieldLabel name={name} edited={edited}>
        {label}
      </FieldLabel>
      <div className="relative">
        <span
          aria-hidden
          className="text-heading pointer-events-none absolute inset-y-0 left-4 flex items-center font-serif text-[28px]"
        >
          ₹
        </span>
        <input
          {...describedBy(field)}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => setValue(tidyAmount(value))}
          placeholder="0"
          autoComplete="off"
          required
          className={`${inputClass(Boolean(error), edited)} text-heading h-17 pr-4 pl-11 font-serif text-[28px] short:h-14`}
        />
      </div>
      {error && <FieldError id={`${name}-note`}>{error}</FieldError>}
    </div>
  );
}
