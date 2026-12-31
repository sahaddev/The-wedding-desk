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

export type InvitationRecord = {
  weddingId: ObjectId;
  familyName: string;
  phone: string;
  email: string | null; // nobody asks for it until invitations are sent by email
  eventIds: ObjectId[];
  /** Reminders will skip an event that was added too late. */
  eventsAdded: { eventId: ObjectId; addedAt: Date }[];
  design: string;
  /** Opens the family's page without an account. Never log it. */
  token: string;
  replies: ReplyRecord[];
  invitationEmail: { status: "not_sent"; sendNumber: number; updatedAt: Date };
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
      $pull: { eventIds: eventId, eventsAdded: { eventId }, replies: { eventId } },
      $set: { updatedAt: new Date() },
    },
    { session: transaction },
  );
}
