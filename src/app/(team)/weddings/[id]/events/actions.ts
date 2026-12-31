"use server";

import type { ObjectId } from "mongodb";
import { refresh } from "next/cache";
import { objectId } from "@/lib/ids";
import { AppError, type Result, toResult } from "@/lib/result";
import { parseInput } from "@/lib/validation";
import { getCurrentUser } from "@/modules/auth/current-user";
import {
  addStep,
  createEvent,
  deleteEvent,
  getEvent,
  removeStep,
  updateEvent,
  updateStep,
} from "@/modules/events/events";
import type { WeddingEvent } from "@/modules/events/types";

export async function createEventAction(
  weddingId: unknown,
  input: unknown,
): Promise<Result<{ eventId: string }>> {
  return toResult(async () => {
    const userId = await loggedInUserId();
    const created = await createEvent(userId, parseInput(objectId, weddingId), input);
    refresh(); // so the Back button doesn't show the pages from before
    return created;
  });
}

export async function updateEventAction(
  weddingId: unknown,
  eventId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(updateEvent, weddingId, eventId, input);
}

export async function deleteEventAction(
  weddingId: unknown,
  eventId: unknown,
  input: unknown,
): Promise<Result<void>> {
  const result = await toResult(async () =>
    deleteEvent(
      await loggedInUserId(),
      parseInput(objectId, weddingId),
      parseInput(objectId, eventId),
      input,
    ),
  );
  // For the new number of replies. Not after deleting, because the page that asks for this
  // would turn into "Page not found".
  if (!result.ok && result.error.code === "CONFLICT") refresh();
  return result;
}

/** What is saved now, for an edit form that someone else's change has overtaken. */
export async function getLatestEventAction(
  weddingId: unknown,
  eventId: unknown,
): Promise<Result<WeddingEvent>> {
  return toResult(async () => {
    const event = await getEvent(
      await loggedInUserId(),
      parseInput(objectId, weddingId),
      parseInput(objectId, eventId),
    );
    refresh();
    return event;
  });
}

export async function addStepAction(
  weddingId: unknown,
  eventId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(addStep, weddingId, eventId, input);
}

export async function updateStepAction(
  weddingId: unknown,
  eventId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(updateStep, weddingId, eventId, input);
}

export async function removeStepAction(
  weddingId: unknown,
  eventId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(removeStep, weddingId, eventId, input);
}

type Change = (
  userId: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,
  input: unknown,
) => Promise<void>;

async function change(
  save: Change,
  weddingId: unknown,
  eventId: unknown,
  input: unknown,
): Promise<Result<void>> {
  const result = await toResult(async () =>
    save(
      await loggedInUserId(),
      parseInput(objectId, weddingId),
      parseInput(objectId, eventId),
      input,
    ),
  );
  // After a conflict, the page must show what the other person saved.
  if (result.ok || result.error.code === "CONFLICT") refresh();
  return result;
}

async function loggedInUserId(): Promise<ObjectId> {
  const user = await getCurrentUser();
  if (user) return user.id;
  throw new AppError("NOT_LOGGED_IN", "Your login has ended. Please log in again.");
}
