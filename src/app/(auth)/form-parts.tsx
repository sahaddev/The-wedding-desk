"use client";

import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";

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

type FieldProps = Omit<ComponentProps<"input">, "value" | "onChange" | "id"> & {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  /** Marks the field red without a message of its own. */
  invalid?: boolean;
  /** Sits inside the field, on the right. */
  children?: ReactNode;
};

/** Keeps what was typed when the form comes back with an error. */
export function Field({
  name,
  label,
  hint,
  error,
  invalid = Boolean(error),
  children,
  ...input
}: FieldProps) {
  const [value, setValue] = useState("");
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3 short:mb-1">
        <label htmlFor={name} className="text-body text-[15px] font-semibold">
          {label}
        </label>
        {hint && !error && (
          <span id={`${name}-note`} className="text-muted text-[13px]">
            {hint}
          </span>
        )}
      </div>
      <div className="relative">
        <input
          {...input}
          id={name}
          name={name}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={error || hint ? `${name}-note` : undefined}
          className={`bg-card text-body placeholder:text-placeholder w-full rounded-lg border py-3 pl-4 short:py-2 transition-colors focus:ring-2 focus:outline-none ${children ? "pr-12" : "pr-4"} ${
            invalid
              ? "border-error focus:border-error focus:ring-error/20"
              : "border-line focus:border-main focus:ring-main/20"
          }`}
        />
        {children}
      </div>
      {error && (
        <p
          id={`${name}-note`}
          className="text-error-deep mt-2 text-sm leading-[22px] short:mt-1 short:text-[13px] short:leading-4"
        >
          {error}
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
      <p>{children}</p>
    </div>
  );
}

export function SubmitButton({
  pending,
  children,
}: {
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="bg-main text-card hover:bg-heading focus-visible:outline-main w-full rounded-lg px-7 py-3.5 text-[15px] short:py-2.5 leading-5 font-semibold tracking-[0.01em] transition focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.99] disabled:opacity-70"
    >
      {children}
    </button>
  );
}
