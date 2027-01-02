import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/result";
import { getCurrentUser } from "@/modules/auth/current-user";
import type { Uploader } from "@/modules/photos/uploads";

const COOKIE = "upload_device";

/** The person's account, or a random name for a guest's device, which only counts photos. */
export async function findUploader(): Promise<Uploader> {
  const user = await getCurrentUser();
  const store = await cookies();
  const known = store.get(COOKIE)?.value;
  const device =
    known && /^[\w-]{22}$/.test(known) ? known : randomBytes(16).toString("base64url");
  if (device !== known) {
    store.set(COOKIE, device, {
      httpOnly: true,
      secure: new URL(getEnv().APP_URL).protocol === "https:",
      sameSite: "strict",
      path: "/api/uploads",
      maxAge: 2 * 24 * 60 * 60,
    });
  }
  return { userId: user?.id ?? null, device };
}

/** Another website can't send this content type here without the browser stopping it. */
export async function readBody(request: Request): Promise<unknown> {
  const type = request.headers.get("content-type") ?? "";
  const body = type.startsWith("application/json")
    ? await request.json().catch(() => null)
    : null;
  if (body === null) {
    throw new AppError("INVALID_INPUT", "Please check the details and try again.");
  }
  return body;
}
