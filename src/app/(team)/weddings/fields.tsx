"use client";

import { useState } from "react";
import { FieldError, FieldLabel, inputClass } from "@/app/(auth)/form-parts";
import { formatDay, isCalendarDay, latestWeddingDay } from "@/lib/dates";

export type FieldProps = {
  name: string;
  initial: string;
  edited: boolean;
  error?: string;
};

export const describedBy = ({ name, error }: FieldProps) => ({
  id: name,
  name,
  "aria-invalid": error ? true : undefined,
  "aria-describedby": error ? `${name}-note` : undefined,
});

export function TimeField({
  label,
  disabled = false,
  note,
  ...field
}: FieldProps & {
  label: string;
  disabled?: boolean;
  /** Something to know about what was just typed. */
  note?: string | false;
}) {
  const { name, edited, error } = field;
  const [time, setTime] = useState(field.initial);
  return (
    <div>
      <FieldLabel name={name} edited={edited} disabled={disabled} optional>
        {label}
      </FieldLabel>
      <input
        {...describedBy(field)}
        type="time"
        value={disabled ? "" : time}
        onChange={(event) => setTime(event.target.value)}
        disabled={disabled}
        className={`${inputClass(Boolean(error), edited)} disabled:bg-chip disabled:text-placeholder min-h-12.5 appearance-none pr-4 disabled:cursor-not-allowed short:min-h-10.5`}
      />
      {error && <FieldError id={`${name}-note`}>{error}</FieldError>}
      <p role="status" className="text-bronze text-sm leading-[22px] not-empty:mt-2">
        {note}
      </p>
    </div>
  );
}

export function TextAreaField({
  label,
  rows,
  placeholder,
  ...field
}: FieldProps & {
  label: string;
  rows: number;
  placeholder: string;
}) {
  const { name, edited, error } = field;
  const [value, setValue] = useState(field.initial);
  return (
    <div>
      <FieldLabel name={name} edited={edited} optional>
        {label}
      </FieldLabel>
      <textarea
        {...describedBy(field)}
        rows={rows}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className={`${inputClass(Boolean(error), edited)} block resize-none pr-4`}
      />
      {error && <FieldError id={`${name}-note`}>{error}</FieldError>}
    </div>
  );
}

/**
 * The browser's own date picker. Browsers write dates in different orders, so 5 June can
 * look like 6 May. Except while the field is in use, the date is spelled out over it.
 */
export function DateField({
  name,
  label,
  today,
  min = today,
  max = latestWeddingDay(today),
  initial,
  edited,
  disabled = false,
  optional = false,
  error,
}: {
  name: string;
  label: string;
  today: string;
  /** The first and last day to offer. Without them, from today to a few years ahead. */
  min?: string;
  max?: string;
  initial: string;
  edited?: boolean;
  disabled?: boolean;
  optional?: boolean;
  error?: string;
}) {
  const [day, setDay] = useState(initial);
  const shownDay = !disabled && isCalendarDay(day) ? formatDay(day) : null;
  return (
    <div>
      <FieldLabel name={name} edited={edited} disabled={disabled} optional={optional}>
        {label}
      </FieldLabel>
      <div className="relative">
        <input
          id={name}
          name={name}
          type="date"
          min={min}
          max={max}
          value={day}
          onChange={(event) => setDay(event.target.value)}
          disabled={disabled}
          required={!optional}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${name}-note` : undefined}
          className={`${inputClass(Boolean(error), edited)} peer disabled:bg-chip min-h-12.5 appearance-none pr-4 disabled:cursor-not-allowed short:min-h-10.5`}
        />
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-y-px right-12 left-px flex items-center rounded-l-lg pl-4 peer-focus:hidden ${disabled ? "bg-chip" : "bg-card"} ${shownDay ? "text-body" : "text-placeholder"}`}
        >
          {shownDay ?? "Select a date"}
        </span>
      </div>
      {error && <FieldError id={`${name}-note`}>{error}</FieldError>}
    </div>
  );
}
