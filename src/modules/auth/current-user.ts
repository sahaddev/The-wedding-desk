import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getEnv } from "@/lib/env";
import { logUnexpected } from "@/lib/result";
import { findUserByToken, type User } from "./accounts";
import { endSession, type NewSession } from "./sessions";

const COOKIE = "session";

/** Gives this browser a new session, and ends the one it had before. */
export async function saveSessionCookie({ token, expiresAt }: NewSession): Promise<void> {
  const store = await cookies();
  const previous = store.get(COOKIE)?.value;
  store.set(COOKIE, token, {
    httpOnly: true,
    // Local development runs without https, where some browsers drop secure cookies.
    secure: new URL(getEnv().APP_URL).protocol === "https:",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  // The person is logged in by now. If this fails, the old session just expires later.
  if (previous) await endSession(previous).catch(logUnexpected);
}

/** Ends this browser's session in the database, then forgets its cookie. */
export async function endCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await endSession(token);
  store.delete(COOKIE);
}

/** The logged-in person, or `null`. Looked up once per request. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? findUserByToken(token) : null;
});

/** For pages that need a login. Anyone else goes to the login page. */
export async function requireUser(): Promise<User> {
  return (await getCurrentUser()) ?? redirect("/login");
}
