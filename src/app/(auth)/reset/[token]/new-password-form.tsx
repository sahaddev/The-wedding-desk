"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useOneAtATime } from "@/app/one-at-a-time";
import { resetPasswordAction } from "../../actions";
import {
  ErrorBanner,
  PasswordField,
  SubmitButton,
  useFocusFirstError,
} from "../../form-parts";
import { keepAnswers } from "../../keep-answers";

export function NewPasswordForm({ token }: { token: string }) {
  const [result, action, pending] = useActionState(
    keepAnswers(resetPasswordAction),
    null,
  );
  const mayStart = useOneAtATime(pending);
  const form = useFocusFirstError(result);
  const error = result?.ok === false ? result.error : undefined;

  return (
    <>
      {error && !error.fields && (
        <ErrorBanner>
          {error.message}{" "}
          {error.code === "LINK_EXPIRED" && (
            <Link href="/reset" className="font-semibold underline underline-offset-2">
              Send a new link
            </Link>
          )}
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
        <PasswordField
          name="password"
          label="New password"
          placeholder="Choose a password"
          hint="At least 10 characters"
          autoComplete="new-password"
          required
          error={error?.fields?.password}
        />
        <SubmitButton pending={pending}>
          {pending ? "Saving…" : "Save and log in"}
        </SubmitButton>
      </form>
    </>
  );
}
