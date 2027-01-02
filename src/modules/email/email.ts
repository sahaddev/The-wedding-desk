import "server-only";
import { randomUUID } from "node:crypto";
import { MongoServerError } from "mongodb";
import { getCollection } from "@/lib/db/client";
import { getEmailSettings } from "@/lib/env";
import { logUnexpected } from "@/lib/result";
import type { EmailMessage } from "./messages";
import { keepForDeveloper } from "./outbox";

type Usage = { day: string; sentCount: number };

const usage = () => getCollection<Usage>("emailUsage");

/** The email wasn't accepted. The message never holds the address or the link. */
export class EmailError extends Error {
  override name = "EmailError";

  /** True when nobody knows. A link in that email must then keep working. */
  readonly mayHaveArrived: boolean;

  constructor(message: string, mayHaveArrived = false) {
    super(message);
    this.mayHaveArrived = mayHaveArrived;
  }
}

type Settings = Record<string, string | undefined>;

/**
 * Only the live site may email anyone. Everywhere else, such as a preview or a developer's
 * computer, real email goes only to the addresses in EMAIL_TEST_RECIPIENTS. A developer can
 * put * there to email anyone from `npm run dev`. Previews and the tests ignore it.
 */
export function mayEmail(address: string, env: Settings = process.env): boolean {
  if (env.VERCEL_ENV === "production") return true;
  const approved = (env.EMAIL_TEST_RECIPIENTS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase());
  if (address === "") return false;
  if (env.NODE_ENV === "development" && !env.VERCEL_ENV && approved.includes("*")) {
    return true;
  }
  return approved.includes(address.toLowerCase());
}

/**
 * Sends one account email straight away, and throws if it didn't go out. These emails are
 * never queued or stored, because they hold secret links.
 *
 * During development every email is kept for the page at /dev/emails instead, and also
 * sent if the address is approved. It returns "kept" when that page is the only place the
 * email went to.
 */
export async function sendEmail(message: EmailMessage): Promise<"sent" | "kept"> {
  if (process.env.NODE_ENV === "development") {
    const note = keepForDeveloper(message);
    if (!mayEmail(message.to)) return "kept";
    try {
      await deliver(message);
      note("sent");
      return "sent";
    } catch (error) {
      note("failed");
      logUnexpected(error);
      return "kept";
    }
  }
  if (!mayEmail(message.to)) {
    throw new EmailError("Refused: this address isn’t in EMAIL_TEST_RECIPIENTS.");
  }
  await deliver(message);
  return "sent";
}

// Resend accepts 10 emails a second. A burst waits its turn instead of failing.
const MOST_WAITS = 3;
const LONGEST_WAIT_MS = 3_000;

async function waitAsAsked(response: Response): Promise<void> {
  const seconds = Number(response.headers.get("retry-after") ?? 1);
  const asked = Number.isFinite(seconds) ? seconds * 1000 : 1000;
  // A little chance, so that emails that waited together don't collide again.
  const wait = Math.min(Math.max(asked, 0), LONGEST_WAIT_MS) + Math.random() * 300;
  await new Promise((done) => setTimeout(done, wait));
}

async function deliver(message: EmailMessage): Promise<void> {
  const { RESEND_API_KEY, EMAIL_FROM, EMAIL_DAILY_LIMIT } = getEmailSettings();
  const day = new Date().toISOString().slice(0, 10); // Resend counts days in UTC
  if (!(await reserveOne(day, EMAIL_DAILY_LIMIT))) {
    throw new EmailError("The daily email limit is used up.");
  }
  const request = {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
      // Resend sends the same key only once, so trying again can't send a second email.
      "Idempotency-Key": randomUUID(),
    },
    body: JSON.stringify({ from: EMAIL_FROM, ...message }),
  };
  let problem = "";
  let mayHaveArrived = false; // stays true, whatever a later attempt answers
  let failures = 0;
  let waits = 0;
  while (failures < 2) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        ...request,
        signal: AbortSignal.timeout(8_000),
      });
      if (response.ok) return;
      // Only the error's short name. Its message can repeat the address.
      const { name } = (await response.json().catch(() => ({}))) as { name?: unknown };
      problem = `status ${response.status}, ${typeof name === "string" ? name : "no name"}`;
      // Not the daily or monthly quota, which also answer 429.
      if (name === "rate_limit_exceeded" && waits < MOST_WAITS) {
        waits++;
        await waitAsAsked(response);
        continue;
      }
      if (response.status < 500) break;
      // These come from a server in between, which doesn't know what Resend did.
      if (response.status === 502 || response.status === 504) mayHaveArrived = true;
    } catch {
      problem = "no answer";
      mayHaveArrived = true;
    }
    failures++;
  }
  // An email that may have gone out stays counted.
  if (!mayHaveArrived) await usage().updateOne({ day }, { $inc: { sentCount: -1 } });
  throw new EmailError(`Resend didn’t accept an email: ${problem}.`, mayHaveArrived);
}

async function reserveOne(day: string, limit: number, retry = true): Promise<boolean> {
  try {
    await usage().updateOne(
      { day, sentCount: { $lt: limit } },
      { $inc: { sentCount: 1 } },
      { upsert: true },
    );
    return true;
  } catch (error) {
    // The day's record exists, so either it is full or it was created just now.
    if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    return retry ? reserveOne(day, limit, false) : false;
  }
}
