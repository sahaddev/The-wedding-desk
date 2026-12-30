"use server";

import type { ObjectId } from "mongodb";
import { refresh } from "next/cache";
import { objectId } from "@/lib/ids";
import { AppError, type Result, toResult } from "@/lib/result";
import { parseInput } from "@/lib/validation";
import { getCurrentUser } from "@/modules/auth/current-user";
import {
  addStarterTasks,
  createTask,
  deleteTask,
  getTask,
  setTaskStatus,
  type Respelled,
  updateTask,
} from "@/modules/tasks/tasks";
import type { Task } from "@/modules/tasks/types";

export async function createTaskAction(
  weddingId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(weddingId, async (userId, wedding) => {
    await createTask(userId, wedding, input);
  });
}

export async function addStarterTasksAction(
  weddingId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) => addStarterTasks(userId, wedding, input));
}

export async function updateTaskAction(
  weddingId: unknown,
  taskId: unknown,
  input: unknown,
): Promise<Result<{ respelled: Respelled | null }>> {
  return change(weddingId, (userId, wedding) =>
    updateTask(userId, wedding, parseInput(objectId, taskId), input),
  );
}

export async function setTaskStatusAction(
  weddingId: unknown,
  taskId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) =>
    setTaskStatus(userId, wedding, parseInput(objectId, taskId), input),
  );
}

export async function deleteTaskAction(
  weddingId: unknown,
  taskId: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) =>
    deleteTask(userId, wedding, parseInput(objectId, taskId)),
  );
}

/** What is saved now, for an edit form that someone else's change has overtaken. */
export async function getLatestTaskAction(
  weddingId: unknown,
  taskId: unknown,
): Promise<Result<Task>> {
  return toResult(async () =>
    getTask(
      await loggedInUserId(),
      parseInput(objectId, weddingId),
      parseInput(objectId, taskId),
    ),
  );
}

async function change<T>(
  weddingId: unknown,
  save: (userId: ObjectId, weddingId: ObjectId) => Promise<T>,
): Promise<Result<T>> {
  const result = await toResult(async () =>
    save(await loggedInUserId(), parseInput(objectId, weddingId)),
  );
  // Most refusals mean that the page is out of date, such as after someone else's change.
  if (result.ok || result.error.code !== "NOT_LOGGED_IN") refresh();
  return result;
}

async function loggedInUserId(): Promise<ObjectId> {
  const user = await getCurrentUser();
  if (user) return user.id;
  throw new AppError("NOT_LOGGED_IN", "Your login has ended. Please log in again.");
}
