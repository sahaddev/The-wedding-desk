"use client";

import { useActionState } from "react";
import { logOutAction } from "@/app/(auth)/actions";

export function LogOutButton() {
  const [result, action, pending] = useActionState(logOutAction, null);
  return (
    <form action={action} className="flex items-center gap-4">
      {result?.ok === false && (
        <p role="alert" className="text-error-deep text-sm">
          {result.error.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="bg-card border-line text-heading hover:border-heading rounded-xl border px-5 py-2.5 text-[15px] leading-5 font-semibold whitespace-nowrap transition disabled:opacity-70"
      >
        Log out
      </button>
    </form>
  );
}
