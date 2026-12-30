"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useOneAtATime } from "@/app/one-at-a-time";
import { requestResetAction } from "../actions";
import { ErrorBanner, Field, SubmitButton, useFocusFirstError } from "../form-parts";
import { keepAnswers } from "../keep-answers";

const linkClass =
  "text-main hover:text-heading ml-1 text-[15px] font-semibold hover:underline";

export function RequestForm() {
  const [result, action, pending] = useActionState(keepAnswers(requestResetAction), null);
  const mayStart = useOneAtATime(pending);
  const form = useFocusFirstError(result);
  const error = result?.ok === false ? result.error : undefined;

  return (
    <>
      {result?.ok && (
        <div
          role="status"
          className="bg-section border-line text-body mb-6 rounded-lg border px-4 py-3 text-[15px] leading-6 short:mb-3"
        >
          <p className="font-semibold">Check your email</p>
          <p className="text-muted wrap-anywhere">
            If {result.data.email} has an account, we’ve sent it a link. The link works
            for 1 hour. If nothing arrives, look in your spam folder.
          </p>
        </div>
      )}
      {error && !error.fields && <ErrorBanner>{error.message}</ErrorBanner>}
      <form
        ref={form}
        action={action}
        onSubmit={(event) => {
          if (!mayStart()) event.preventDefault();
        }}
        noValidate
        className="space-y-5 short:space-y-3"
      >
        <Field
          name="email"
          type="email"
          label="Email"
          placeholder="you@example.com"
          autoComplete="email"
          required
          error={error?.fields?.email}
        />
        <SubmitButton pending={pending}>
          {pending ? "Sending…" : result?.ok ? "Send another link" : "Send the link"}
        </SubmitButton>
      </form>
      <p className="text-muted mt-6 text-center text-sm leading-[22px] short:mt-3">
        Remembered it?{" "}
        <Link href="/login" prefetch={false} className={linkClass}>
          Log in
        </Link>
      </p>
    </>
  );
}
