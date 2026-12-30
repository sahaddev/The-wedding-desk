import "server-only";
import type { ClientSession, ObjectId } from "mongodb";
import { getCollection } from "@/lib/db/client";
import type { TaskStatus } from "./types";

export type TaskRecord = {
  weddingId: ObjectId;
  title: string;
  /** `userId` is empty for a typed name, such as an uncle's. */
  assignee: { userId: ObjectId | null; name: string } | null;
  dueDate: string | null;
  eventId: ObjectId | null;
  status: TaskStatus;
  createdAt: Date;
  updatedAt: Date;
};

export const tasks = () => getCollection<TaskRecord>("tasks");

/**
 * For the team module, in the transaction that removes someone. Their tasks keep the name,
 * but it becomes a plain one.
 */
export async function unlinkMember(
  weddingId: ObjectId,
  userId: ObjectId,
  transaction: ClientSession,
): Promise<void> {
  await tasks().updateMany(
    { weddingId, "assignee.userId": userId },
    { $set: { "assignee.userId": null } },
    { session: transaction },
  );
}

/**
 * For the team module, when an invited person turns out to have an account. The tasks they
 * were given follow them, with the name their account has.
 */
export async function relinkMember(
  weddingId: ObjectId,
  invitedId: ObjectId,
  member: { userId: ObjectId; name: string },
  transaction: ClientSession,
): Promise<void> {
  await tasks().updateMany(
    { weddingId, "assignee.userId": invitedId },
    { $set: { assignee: { userId: member.userId, name: member.name } } },
    { session: transaction },
  );
}

/**
 * For the events module, in the transaction that deletes an event. Its tasks stay. This
 * is apart from the other task functions, because those read events.
 */
export async function unlinkEvent(
  weddingId: ObjectId,
  eventId: ObjectId,
  transaction: ClientSession,
): Promise<void> {
  await tasks().updateMany(
    { weddingId, eventId },
    { $set: { eventId: null } },
    { session: transaction },
  );
}
