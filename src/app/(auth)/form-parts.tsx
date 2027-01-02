"use client";

import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import type { ActionError } from "@/lib/result";

/**
 * Moves to the first wrong field each time a submit comes back. Screen readers then
 * read out that field with its error.
 */
export function useFocusFirstError(result: unknown) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!result) return;
    form.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
  }, [result]);
  return form;
}

type FieldProps = Omit<
  ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "id"
> & {
  name: string;
  label: string;
  /** What the field holds at first. */
  initial?: string;
  hint?: string;
  /** A line below the field, which stays when there is an error. */
  help?: string;
  error?: string;
  optional?: boolean;
  /** Changed since it was last saved. */
  edited?: boolean;
  /** Marks the field red without a message of its own. */
  invalid?: boolean;
  /** Sits inside the field, on the right. */
  children?: ReactNode;
};

export const inputClass = (invalid: boolean, edited = false) =>
  `bg-card text-body placeholder:text-placeholder w-full rounded-lg border py-3 pl-4 short:py-2 transition-colors focus:ring-2 focus:outline-none ${
    invalid
      ? "border-error focus:border-error focus:ring-error/20"
      : `focus:border-main focus:ring-main/20 ${edited ? "border-gold" : "border-line"}`
  }`;

/** The line above a field: its name, and a mark once it has unsaved changes. */
export function FieldLabel({
  name,
  optional,
  edited,
  disabled,
  children,
}: {
  name: string;
  optional?: boolean;
  edited?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3 short:mb-1">
      <label
        htmlFor={name}
        className={`text-[15px] font-semibold ${disabled ? "text-placeholder" : "text-body"}`}
      >
        {children}
        {optional && <span className="text-placeholder font-normal"> (optional)</span>}
      </label>
      {edited && (
        <span className="text-bronze flex items-center gap-1.5 text-[13px] font-medium">
          <span aria-hidden className="bg-gold size-1.5 rounded-full" />
          Edited
        </span>
      )}
    </div>
  );
}

export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p
      id={id}
      className="text-error-deep mt-2 text-sm leading-[22px] short:mt-1 short:text-[13px] short:leading-4"
    >
      {children}
    </p>
  );
}

/** Keeps what was typed when the form comes back with an error. */
export function Field({
  name,
  label,
  initial = "",
  hint,
  help,
  error,
  optional,
  edited,
  invalid = Boolean(error),
  children,
  ...input
}: FieldProps) {
  const [value, setValue] = useState(initial);
  const notes = [(error || hint) && `${name}-note`, help && `${name}-help`];
  return (
    <div>
      {hint ? (
        <div className="mb-2 flex items-baseline justify-between gap-3 short:mb-1">
          <label htmlFor={name} className="text-body text-[15px] font-semibold">
            {label}
          </label>
          {!error && (
            <span id={`${name}-note`} className="text-muted text-[13px]">
              {hint}
            </span>
          )}
        </div>
      ) : (
        <FieldLabel name={name} optional={optional} edited={edited}>
          {label}
        </FieldLabel>
      )}
      <div className="relative">
        <input
          {...input}
          id={name}
          name={name}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={notes.filter(Boolean).join(" ") || undefined}
          className={`${inputClass(invalid, edited)} read-only:bg-section read-only:text-muted ${children ? "pr-12" : "pr-4"}`}
        />
        {children}
      </div>
      {error && <FieldError id={`${name}-note`}>{error}</FieldError>}
      {help && (
        <p id={`${name}-help`} className="text-muted mt-2 text-sm leading-[22px]">
          {help}
        </p>
      )}
    </div>
  );
}

export function PasswordField(props: Omit<FieldProps, "type" | "children">) {
  const [shown, setShown] = useState(false);
  return (
    <Field {...props} type={shown ? "text" : "password"}>
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-label={shown ? "Hide password" : "Show password"}
        className="text-muted hover:text-heading focus-visible:outline-main absolute inset-y-0 right-0 flex items-center rounded-lg px-3.5 transition-colors"
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="size-5"
        >
          <path d="M2 12c2-4 5.6-6.5 10-6.5S20 8 22 12c-2 4-5.6 6.5-10 6.5S4 16 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {shown && <path d="M4 3.5 20 20.5" />}
        </svg>
      </button>
    </Field>
  );
}

export function ErrorBanner({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="border-error/30 bg-error-light/60 text-error-deep mb-6 flex items-start gap-3 rounded-lg border px-4 py-3 short:mb-3 short:py-2 text-sm leading-[22px]"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className="text-error mt-px size-5 shrink-0"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5v5M12 16.5v.01" />
      </svg>
      <p className="min-w-0">{children}</p>
    </div>
  );
}

/**
 * An error from saving a form. When the login has ended, it opens the login page in a new
 * tab, so everything typed here stays.
 */
export function SaveErrorBanner({ error }: { error: ActionError }) {
  if (error.code !== "NOT_LOGGED_IN") return <ErrorBanner>{error.message}</ErrorBanner>;
  return (
    <ErrorBanner>
      Your login has ended.{" "}
      <a
        href="/login"
        target="_blank"
        className="font-semibold underline underline-offset-2"
      >
        Log in again in a new tab
      </a>
      , then come back here and try again. Your answers are still here.
    </ErrorBanner>
  );
}

export function SubmitButton({
  pending,
  nothingToSave = false,
  form,
  children,
}: {
  pending: boolean;
  nothingToSave?: boolean;
  /** The form's id, when the button sits outside it. */
  form?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      form={form}
      disabled={pending || nothingToSave}
      className={`focus-visible:outline-main w-full rounded-lg px-7 py-3.5 text-[15px] leading-5 font-semibold tracking-[0.01em] transition focus-visible:outline-2 focus-visible:outline-offset-2 short:py-2.5 ${
        nothingToSave
          ? "bg-chip text-placeholder cursor-not-allowed"
          : "bg-main text-card hover:bg-heading active:scale-[0.99] disabled:opacity-70"
      }`}
    >
      {children}
    </button>
  );
}
