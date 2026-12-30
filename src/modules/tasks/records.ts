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
