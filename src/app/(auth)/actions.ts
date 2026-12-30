"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { callerFrom } from "@/lib/caller";
import { type Result, toResult } from "@/lib/result";
import { logIn, signUp } from "@/modules/auth/accounts";
import { endCurrentSession, saveSessionCookie } from "@/modules/auth/current-user";

export async function signUpAction(
  _previous: unknown,
  form: FormData,
): Promise<Result<never>> {
  return toResult(async () => {
    const caller = callerFrom(await headers());
    await saveSessionCookie(await signUp(Object.fromEntries(form), caller));
    redirect("/weddings");
  });
}

export async function logInAction(
  _previous: unknown,
  form: FormData,
): Promise<Result<never>> {
  return toResult(async () => {
    const caller = callerFrom(await headers());
    await saveSessionCookie(await logIn(Object.fromEntries(form), caller));
    redirect("/weddings");
  });
}

export async function logOutAction(): Promise<Result<never>> {
  return toResult(async () => {
    await endCurrentSession();
    redirect("/login");
  });
}
