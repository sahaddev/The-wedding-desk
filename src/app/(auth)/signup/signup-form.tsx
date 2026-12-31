"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useOneAtATime } from "@/app/one-at-a-time";
import { signUpAction } from "../actions";
import {
  ErrorBanner,
  Field,
  PasswordField,
  SubmitButton,
  useFocusFirstError,
} from "../form-parts";
import { keepAnswers } from "../keep-answers";

export function SignUpForm() {
  const [result, action, pending] = useActionState(keepAnswers(signUpAction), null);
  const mayStart = useOneAtATime(pending);
  const form = useFocusFirstError(result);
  const error = result?.ok === false ? result.error : undefined;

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
          name="name"
          type="text"
          label="Your name"
          placeholder="Enter your name"
          autoComplete="name"
          required
          error={error?.fields?.name}
        />
        <Field
          name="email"
          type="email"
          label="Email"
          placeholder="you@example.com"
          autoComplete="email"
          required
          error={error?.fields?.email}
        />
        <PasswordField
          name="password"
          label="Password"
          placeholder="Choose a password"
          hint="At least 10 characters"
          autoComplete="new-password"
          required
          error={error?.fields?.password}
        />
        <SubmitButton pending={pending}>
          {pending ? "Creating your account…" : "Create account"}
        </SubmitButton>
      </form>
      <p className="text-muted mt-6 text-center short:mt-3 text-sm leading-[22px]">
        Already have an account?{" "}
        <Link
          href="/login"
          prefetch={false}
          className="text-main hover:text-heading ml-1 text-[15px] font-semibold hover:underline"
        >
          Log in
        </Link>
      </p>
    </>
  );
}
