"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useOneAtATime } from "@/app/one-at-a-time";
import { logInAction } from "../actions";
import {
  ErrorBanner,
  Field,
  PasswordField,
  SubmitButton,
  useFocusFirstError,
} from "../form-parts";
import { keepAnswers } from "../keep-answers";

export function LogInForm() {
  const [result, action, pending] = useActionState(keepAnswers(logInAction), null);
  const mayStart = useOneAtATime(pending);
  const form = useFocusFirstError(result);
  const error = result?.ok === false ? result.error : undefined;
  const wrongLogin = error?.code === "INVALID_LOGIN";

  return (
    <>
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
          invalid={wrongLogin || Boolean(error?.fields?.email)}
        />
        <div>
          <PasswordField
            name="password"
            label="Password"
            placeholder="Enter your password"
            autoComplete="current-password"
            required
            error={error?.fields?.password}
            invalid={wrongLogin || Boolean(error?.fields?.password)}
          />
          <p className="mt-2 text-right">
            <Link
              href="/reset"
              prefetch={false}
              className="text-main hover:text-heading text-[13px] font-semibold hover:underline"
            >
              Forgot password?
            </Link>
          </p>
        </div>
        <SubmitButton pending={pending}>
          {pending ? "Logging in…" : "Log in"}
        </SubmitButton>
      </form>
      <p className="text-muted mt-6 text-center short:mt-3 text-sm leading-[22px]">
        New here?{" "}
        <Link
          href="/signup"
          prefetch={false}
          className="text-main hover:text-heading ml-1 text-[15px] font-semibold hover:underline"
        >
          Create your wedding
        </Link>
      </p>
    </>
  );
}
