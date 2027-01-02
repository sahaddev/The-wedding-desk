"use client";

import { useActionState } from "react";
import { logOutAction } from "@/app/(auth)/actions";
import { keepAnswers } from "@/app/(auth)/keep-answers";
import { useOneAtATime } from "@/app/one-at-a-time";
import { LEAVES_PAGE } from "./unsaved-guard";

const looks = {
  button:
    "bg-card border-line text-heading hover:border-heading rounded-xl border px-5 py-2.5",
  quiet:
    "text-muted hover:text-heading px-2 lg:-ml-2 py-3.5 hover:underline short:py-2.5",
};

export function LogOutButton({ look = "button" }: { look?: keyof typeof looks }) {
  const [result, action, pending] = useActionState(keepAnswers(logOutAction), null);
  const mayStart = useOneAtATime(pending);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!mayStart()) event.preventDefault();
      }}
      {...LEAVES_PAGE}
      className="flex items-center justify-center gap-4"
    >
      {result?.ok === false && (
        <p role="alert" className="text-error-deep text-sm">
          {result.error.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className={`text-[15px] leading-5 font-semibold whitespace-nowrap transition disabled:opacity-70 ${looks[look]}`}
      >
        Log out
      </button>
    </form>
  );
}
