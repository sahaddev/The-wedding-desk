"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { OpenInvite } from "@/modules/team/team";
import { joinWeddingAction } from "../../actions";
import {
  ErrorBanner,
  Field,
  PasswordField,
  SubmitButton,
  useFocusFirstError,
} from "../../form-parts";
import { keepAnswers } from "../../keep-answers";

export function JoinForm({
  token,
  email,
  way,
}: {
  token: string;
  email: string;
  way: OpenInvite["way"];
}) {
  const [result, action, pending] = useActionState(keepAnswers(joinWeddingAction), null);
  const mayStart = useOneAtATime(pending);
  const form = useFocusFirstError(result);
  const error = result?.ok === false ? result.error : undefined;
  const wrongLogin = error?.code === "INVALID_LOGIN";

  return (
    <>
      {error && !error.fields && (
        <ErrorBanner>
          {error.message}
          {error.code === "LINK_EXPIRED" &&
            " Ask the person who added you to send a new one."}
        </ErrorBanner>
      )}
      <form
        ref={form}
        action={action}
        onSubmit={(event) => {
          if (!mayStart()) event.preventDefault();
        }}
        noValidate
        className="space-y-5 short:space-y-3"
      >
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="way" value={way} />
        <Field
          name="email"
          type="email"
          label="Email"
          initial={email}
          autoComplete="username"
          readOnly
        >
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
            className="text-muted pointer-events-none absolute inset-y-0 right-3.5 my-auto size-5"
          >
            <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
            <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v1.5" />
          </svg>
        </Field>
        {way === "replace" && (
          <p className="bg-gold-light/40 border-gold text-body rounded-lg border px-4 py-3 text-[15px] leading-[22px]">
            You already have an account.{" "}
            <strong className="font-semibold">This will replace your password</strong> and
            log you out on your other devices.
          </p>
        )}
        {(way === "new" || way === "replace") && (
          <PasswordField
            name="password"
            label={way === "new" ? "Create a password" : "New password"}
            placeholder="Choose a password"
            hint="At least 10 characters"
            autoComplete="new-password"
            required
            error={error?.fields?.password}
          />
        )}
        {way === "login" && (
          <div>
            <PasswordField
              name="password"
              label="Your password"
              placeholder="Enter your password"
              autoComplete="current-password"
              required
              error={error?.fields?.password}
              invalid={wrongLogin || Boolean(error?.fields?.password)}
            />
            <div className="mt-2 flex items-start justify-between gap-4 text-[13px] leading-5">
              <p className="text-muted">You already have an account.</p>
              <Link
                href="/reset"
                target="_blank"
                className="text-main hover:text-heading shrink-0 font-semibold hover:underline"
              >
                Forgot password?
              </Link>
            </div>
          </div>
        )}
        <SubmitButton pending={pending}>
          {pending ? "Joining…" : "Join the wedding"}
        </SubmitButton>
      </form>
    </>
  );
}
