import "server-only";
import type { EmailMessage } from "./messages";

export type KeptEmail = EmailMessage & {
  id: number;
  at: Date;
  /** Whether it was also really sent. */
  delivery: "kept" | "sent" | "failed";
};

const MOST_KEPT = 50;

// In memory only, so the links are never written to a file or the database. Kept on
// globalThis so that reloads in development don't lose them.
const store = globalThis as typeof globalThis & { weddingDeskOutbox?: KeptEmail[] };

/**
 * The page at /dev/emails and everything it shows exist only while `npm run dev` runs. A
 * built site always has NODE_ENV "production", so nothing is ever kept there.
 */
export const isDevelopment = () => process.env.NODE_ENV === "development";

/** Keeps an email for the developer. Returns how to note what became of it. */
export function keepForDeveloper(
  message: EmailMessage,
): (delivery: KeptEmail["delivery"]) => void {
  if (!isDevelopment()) throw new Error("Refused: emails are only kept in development.");
  const outbox = (store.weddingDeskOutbox ??= []);
  const kept: KeptEmail = {
    ...message,
    id: (outbox[0]?.id ?? 0) + 1,
    at: new Date(),
    delivery: "kept",
  };
  outbox.unshift(kept);
  outbox.length = Math.min(outbox.length, MOST_KEPT);
  console.info(`Email kept. Open it at ${process.env.APP_URL ?? ""}/dev/emails`);
  return (delivery) => {
    kept.delivery = delivery;
  };
}

/** Newest first. */
export const listKeptEmails = (): KeptEmail[] =>
  isDevelopment() ? (store.weddingDeskOutbox ?? []) : [];
