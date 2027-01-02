import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** Goes out with an invitation or a reminder, and comes back in Resend's reports about it. */
export const REPORT_TAG = "family_email";

const LONGEST_DELAY_SECONDS = 5 * 60;

/**
 * Whether Resend really sent this request. `body` must be exactly the text that arrived.
 * An old one is refused, so a copied request can't be used again later.
 */
export function isFromResend(
  headers: Headers,
  body: string,
  secret: string,
  now = new Date(),
): boolean {
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signatures = headers.get("svix-signature");
  if (!id || !timestamp || !signatures) return false;
  const age = Math.abs(now.getTime() / 1000 - Number(timestamp));
  if (!(age <= LONGEST_DELAY_SECONDS)) return false;
  const expected = createHmac(
    "sha256",
    Buffer.from(secret.replace(/^whsec_/, ""), "base64"),
  )
    .update(`${id}.${timestamp}.${body}`)
    .digest();
  // There can be several, such as while the secret is being changed.
  return signatures.split(" ").some((entry) => {
    const [version, signature = ""] = entry.split(",");
    const given = Buffer.from(signature, "base64");
    return (
      version === "v1" &&
      given.length === expected.length &&
      timingSafeEqual(given, expected)
    );
  });
}

// Resend gave up on the email, such as for an address that doesn't exist.
const LOST = ["email.bounced", "email.failed", "email.suppressed"];

const report = z.object({
  type: z.string(),
  data: z.object({ tags: z.object({ [REPORT_TAG]: z.string().max(200) }) }),
});

/** The key of a family's email that didn't arrive, or `null` for any other report. */
export function readLostEmail(body: string): string | null {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return null;
  }
  const parsed = report.safeParse(json);
  if (!parsed.success || !LOST.includes(parsed.data.type)) return null;
  return parsed.data.data.tags[REPORT_TAG] ?? null;
}
