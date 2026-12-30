import "server-only";
import type { ObjectId } from "mongodb";
import { notFound } from "next/navigation";
import { objectId } from "@/lib/ids";
import { AppError } from "@/lib/result";
import { requireUser } from "@/modules/auth/current-user";
import { getEvent, getEvents, getUpcomingEvents } from "@/modules/events/events";
import type { WeddingEvent } from "@/modules/events/types";
import { getTasks, getTaskSummary, type TaskSummary } from "@/modules/tasks/tasks";
import type { Task } from "@/modules/tasks/types";
import { getTeamNames } from "@/modules/team/members";
import { getTeam } from "@/modules/team/team";
import type { TeamMember } from "@/modules/team/types";
import { type Dashboard, getDashboard } from "@/modules/weddings/dashboard";
import { getWedding, type Wedding } from "@/modules/weddings/weddings";

const HIDDEN = ["NOT_FOUND", "NOT_ALLOWED"];

type Params = Promise<{ id: string }>;
type EventParams = Promise<{ id: string; eventId: string }>;

export function loadWedding(params: Params): Promise<Wedding> {
  return load(params, getWedding);
}

export function loadDashboard(params: Params): Promise<Dashboard> {
  return load(params, getDashboard);
}

export function loadEvents(params: Params): Promise<WeddingEvent[]> {
  return load(params, getEvents);
}

export function loadUpcomingEvents(params: Params) {
  return load(params, getUpcomingEvents);
}

export function loadTasks(params: Params): Promise<Task[]> {
  return load(params, getTasks);
}

export function loadTaskSummary(params: Params): Promise<TaskSummary> {
  return load(params, getTaskSummary);
}

export function loadTeamNames(params: Params): Promise<string[]> {
  return load(params, getTeamNames);
}

/** Managers see "Page not found" here, also when they open the address directly. */
export function loadTeam(params: Params): Promise<TeamMember[]> {
  return load(params, getTeam);
}

export async function loadEvent(params: EventParams): Promise<WeddingEvent> {
  const eventId = objectId.safeParse((await params).eventId);
  if (!eventId.success) notFound();
  return load(params, (userId, weddingId) => getEvent(userId, weddingId, eventId.data));
}

/**
 * Reads the wedding in a page's address. Anyone outside its team sees "Page not found",
 * the same as for a wedding that doesn't exist.
 */
async function load<T>(
  params: Params,
  read: (userId: ObjectId, weddingId: ObjectId) => Promise<T>,
): Promise<T> {
  const user = await requireUser();
  const id = objectId.safeParse((await params).id);
  if (!id.success) notFound();
  try {
    return await read(user.id, id.data);
  } catch (error) {
    if (error instanceof AppError && HIDDEN.includes(error.code)) notFound();
    throw error;
  }
}
