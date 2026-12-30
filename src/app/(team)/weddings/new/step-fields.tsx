"use client";

import { useState } from "react";
import { Field, FieldError, FieldLabel, inputClass } from "@/app/(auth)/form-parts";
import { formatDay, isCalendarDay, latestWeddingDay } from "@/lib/dates";

export type Mistakes = Record<string, string>;

const CREATORS = [
  ["bride", "I'm the bride"],
  ["groom", "I'm the groom"],
  ["family", "I'm a family member"],
] as const;

export function CreatorField({ error, labelId }: { error?: string; labelId: string }) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelId}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? "creatorIs-note" : undefined}
      tabIndex={-1}
      className="space-y-3.5 outline-none lg:space-y-4 short:space-y-3"
    >
      {CREATORS.map(([value, label]) => (
        <label
          key={value}
          className={`bg-card text-body has-checked:border-main has-checked:ring-main has-checked:bg-mint-light/15 has-checked:text-heading has-focus-visible:outline-main flex min-h-16 cursor-pointer items-center justify-between gap-4 rounded-lg border px-5 py-4 text-lg font-semibold transition-colors has-checked:ring-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 lg:px-6 short:min-h-14 short:py-3 ${
            error ? "border-error" : "border-line hover:border-main/50"
          }`}
        >
          {label}
          <input type="radio" name="creatorIs" value={value} className="peer sr-only" />
          <span
            aria-hidden
            className="border-line text-card peer-checked:border-main peer-checked:bg-main flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-3.5"
            >
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          </span>
        </label>
      ))}
      {error && <FieldError id="creatorIs-note">{error}</FieldError>}
    </div>
  );
}

export function CoupleFields({ mistakes }: { mistakes: Mistakes }) {
  return (
    <div className="space-y-5 short:space-y-4">
      <Field
        name="brideName"
        type="text"
        label="Bride's name"
        placeholder="Enter the bride's name"
        autoComplete="off"
        required
        error={mistakes.brideName}
      />
      <Field
        name="groomName"
        type="text"
        label="Groom's name"
        placeholder="Enter the groom's name"
        autoComplete="off"
        required
        error={mistakes.groomName}
      />
      <p className="text-muted text-sm leading-[22px]">
        These names appear on your website and invitations.
      </p>
    </div>
  );
}

export function DayAndPlaceFields({
  mistakes,
  today,
}: {
  mistakes: Mistakes;
  today: string;
}) {
  return (
    <div className="space-y-5 short:space-y-4">
      <DayField today={today} error={mistakes.weddingDate} />
      <Field
        name="city"
        type="text"
        label="City"
        placeholder="Enter the city"
        autoComplete="off"
        required
        error={mistakes.city}
      />
    </div>
  );
}

/** The wedding date, or "We haven't decided yet". A `saved` date of `null` ticks the box. */
export function DayField({
  today,
  saved,
  edited,
  error,
}: {
  today: string;
  saved?: string | null;
  edited?: boolean;
  error?: string;
}) {
  const [undecided, setUndecided] = useState(saved === null);
  return (
    <div>
      <DateField
        today={today}
        initial={saved ?? ""}
        edited={edited}
        disabled={undecided}
        error={undecided ? undefined : error}
      />
      <label className="text-body mt-3 inline-flex cursor-pointer items-center gap-3 py-1 text-[15px]">
        <input
          type="checkbox"
          name="undecided"
          checked={undecided}
          onChange={(event) => setUndecided(event.target.checked)}
          className="accent-main size-5 cursor-pointer"
        />
        We haven&apos;t decided yet
      </label>
    </div>
  );
}

/**
 * The browser's own date picker. Browsers write dates in different orders, so 5 June can
 * look like 6 May. Except while the field is in use, the date is spelled out over it.
 */
function DateField({
  today,
  initial,
  edited,
  disabled,
  error,
}: {
  today: string;
  initial: string;
  edited?: boolean;
  disabled: boolean;
  error?: string;
}) {
  const [day, setDay] = useState(initial);
  const shownDay = !disabled && isCalendarDay(day) ? formatDay(day) : null;
  return (
    <div>
      <FieldLabel name="weddingDate" edited={edited} disabled={disabled}>
        Wedding date
      </FieldLabel>
      <div className="relative">
        <input
          id="weddingDate"
          name="weddingDate"
          type="date"
          min={today}
          max={latestWeddingDay(today)}
          value={day}
          onChange={(event) => setDay(event.target.value)}
          disabled={disabled}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "weddingDate-note" : undefined}
          className={`${inputClass(Boolean(error), edited)} peer disabled:bg-chip min-h-12.5 appearance-none pr-4 disabled:cursor-not-allowed short:min-h-10.5`}
        />
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-y-px right-12 left-px flex items-center rounded-l-lg pl-4 peer-focus:hidden ${disabled ? "bg-chip" : "bg-card"} ${shownDay ? "text-body" : "text-placeholder"}`}
        >
          {shownDay ?? "Select a date"}
        </span>
      </div>
      {error && <FieldError id="weddingDate-note">{error}</FieldError>}
    </div>
  );
}
