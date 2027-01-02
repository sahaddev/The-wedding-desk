import "server-only";
import type { ObjectId } from "mongodb";
import { notFound } from "next/navigation";
import type { CategoryChoices } from "@/lib/categories";
import { objectId } from "@/lib/ids";
import { AppError } from "@/lib/result";
import { requireUser } from "@/modules/auth/current-user";
import { getEvent, getEvents, getUpcomingEvents } from "@/modules/events/events";
import type { WeddingEvent } from "@/modules/events/types";
import {
  type ExpenseSummary,
  getExpenseChoices,
  getExpenses,
  getExpenseSummary,
} from "@/modules/expenses/expenses";
import type { Expense } from "@/modules/expenses/types";
import { getTasks, getTaskSummary, type TaskSummary } from "@/modules/tasks/tasks";
import { countEventReplies, getInvitations } from "@/modules/invitations/invitations";
import type { Task } from "@/modules/tasks/types";
import { getTeamNames } from "@/modules/team/members";
import { getTeam } from "@/modules/team/team";
import type { TeamMember } from "@/modules/team/types";
import type { Vendor } from "@/modules/vendors/types";
import { countVendors, getVendorChoices, getVendors } from "@/modules/vendors/vendors";
import { type Dashboard, getDashboard } from "@/modules/weddings/dashboard";
import { getAlbum, getAlbums } from "@/modules/photos/photos";
import type { AlbumPart } from "@/modules/photos/types";
import { getWebsiteSettings } from "@/modules/weddings/website";
import type { WebsiteSettings } from "@/modules/weddings/website-types";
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

/** Managers see "Page not found" for these three as well. */
export function loadExpenses(params: Params): Promise<Expense[]> {
  return load(params, getExpenses);
}

export function loadExpenseChoices(params: Params): Promise<CategoryChoices> {
  return load(params, getExpenseChoices);
}

export function loadExpenseSummary(params: Params): Promise<ExpenseSummary> {
  return load(params, getExpenseSummary);
}

export function loadVendors(params: Params): Promise<Vendor[]> {
  return load(params, getVendors);
}

export function loadVendorChoices(params: Params): Promise<CategoryChoices> {
  return load(params, getVendorChoices);
}

export function loadVendorCount(params: Params): Promise<number> {
  return load(params, countVendors);
}

/** Every family, and the events they can be invited to. */
export function loadInvitations(params: Params) {
  return load(params, getInvitations);
}

export function loadWebsite(params: Params): Promise<WebsiteSettings> {
  return load(params, getWebsiteSettings);
}

export function loadAlbums(params: Params) {
  return load(params, getAlbums);
}

export async function loadAlbum(params: EventParams, part: AlbumPart) {
  const eventId = objectId.safeParse((await params).eventId);
  if (!eventId.success) notFound();
  return load(params, (userId, weddingId) =>
    getAlbum(userId, weddingId, eventId.data, part),
  );
}

/** What deleting an event would take from families. */
export async function loadEventReplies(params: EventParams) {
  const eventId = objectId.safeParse((await params).eventId);
  if (!eventId.success) notFound();
  return load(params, (userId, weddingId) =>
    countEventReplies(userId, weddingId, eventId.data),
  );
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
