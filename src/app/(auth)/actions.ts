"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { callerFrom } from "@/lib/caller";
import { type Result, toResult } from "@/lib/result";
import {
  logIn,
  requestPasswordReset,
  resetPassword,
  sendResetLink,
  signUp,
} from "@/modules/auth/accounts";
import {
  endCurrentSession,
  getCurrentUser,
  saveSessionCookie,
} from "@/modules/auth/current-user";
import { joinWedding } from "@/modules/team/team";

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

/** Its answer never says whether the email has an account, not even by how long it takes. */
export async function requestResetAction(
  _previous: unknown,
  form: FormData,
): Promise<Result<{ email: string }>> {
  return toResult(async () => {
    const caller = callerFrom(await headers());
    const email = await requestPasswordReset(Object.fromEntries(form), caller);
    after(() => sendResetLink(email));
    return { email };
  });
}

export async function resetPasswordAction(
  _previous: unknown,
  form: FormData,
): Promise<Result<never>> {
  return toResult(async () => {
    await saveSessionCookie(await resetPassword(Object.fromEntries(form)));
    redirect("/weddings");
  });
}

export async function joinWeddingAction(
  _previous: unknown,
  form: FormData,
): Promise<Result<never>> {
  const result = await toResult(async () => {
    const [caller, viewer] = [callerFrom(await headers()), await getCurrentUser()];
    const { weddingId, session } = await joinWedding(Object.fromEntries(form), {
      caller,
      viewerId: viewer?.id,
    });
    if (session) await saveSessionCookie(session);
    redirect(`/weddings/${weddingId}`);
  });
  // The page then asks for what the account needs now.
  if (!result.ok && result.error.code === "CONFLICT") refresh();
  return result;
}
