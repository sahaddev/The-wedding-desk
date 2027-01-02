import "server-only";
import type { ClientSession, ObjectId } from "mongodb";
import { getCollection } from "@/lib/db/client";
import { AppError } from "@/lib/result";
import type { ReplyStatus } from "./types";

export type ReplyRecord = {
  eventId: ObjectId;
  status: ReplyStatus;
  headcount: number;
  repliedAt: Date;
};

export type InvitationEmail = {
  /** `unsure` means that nobody knows if it went out. */
  status: "not_sent" | "sending" | "sent" | "failed" | "unsure";
  /** Part of the email's key. It goes up with each new email to this family. */
  sendNumber: number;
  /** Changes with every try, so two people can't both send from the same page. */
  updatedAt: Date;
  /** The address it went to. After a correction, the new one hasn't been emailed yet. */
  to?: string;
  /** When the key was first used. Resend remembers it for 24 hours. */
  keyUsedAt?: Date;
  sentAt?: Date;
};

export type ReminderRecord = {
  /** Part of the email's key. */
  id: ObjectId;
  eventId: ObjectId;
  /** The event's day. An event that moves gets a new reminder for its new day. */
  day: string;
  /** A family whose address is corrected gets a reminder of its own there. */
  to: string;
  /** `waiting` for the email limit. `lost` after Resend reported that it didn't arrive. */
  status: "sending" | "sent" | "failed" | "unsure" | "waiting" | "lost";
  attempts: number;
  updatedAt: Date;
};

export type InvitationRecord = {
  weddingId: ObjectId;
  familyName: string;
  phone: string;
  email: string | null;
  eventIds: ObjectId[];
  /** Reminders skip an event that was added too late. */
  eventsAdded: { eventId: ObjectId; addedAt: Date }[];
  design: string;
  /** Opens the family's page without an account. Never log it. */
  token: string;
  replies: ReplyRecord[];
  invitationEmail: InvitationEmail;
  /** One for each event, day and address, so nobody is reminded twice. Older families have none. */
  reminders?: ReminderRecord[];
  createdAt: Date;
  updatedAt: Date;
};

export const invitations = () => getCollection<InvitationRecord>("invitations");

/**
 * For the events module, in the transaction that deletes an event. The families stay, but
 * their replies about it go. If there are more than the `seenReplies` that the question
 * named, this throws `CONFLICT`, so nobody deletes replies they didn't know about. This is
 * apart from the other functions, because those read events.
 */
export async function removeEvent(
  weddingId: ObjectId,
  eventId: ObjectId,
  seenReplies: number,
  transaction: ClientSession,
): Promise<void> {
  // A reply sent after this count changes an invitation that is changed below too. The
  // database then starts the transaction again, with a new count.
  const replies = await invitations().countDocuments(
    { weddingId, eventIds: eventId, "replies.eventId": eventId },
    { session: transaction },
  );
  const more = replies - seenReplies;
  if (more > 0) {
    throw new AppError(
      "CONFLICT",
      `${more === 1 ? "1 more reply has" : `${more} more replies have`} arrived since you opened this page, so nothing was deleted. The number above is the latest.`,
    );
  }
  await invitations().updateMany(
    { weddingId, eventIds: eventId },
    {
      $pull: {
        eventIds: eventId,
        eventsAdded: { eventId },
        replies: { eventId },
        reminders: { eventId },
      },
      $set: { updatedAt: new Date() },
    },
    { session: transaction },
  );
}
