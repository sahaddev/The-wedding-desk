import "server-only";
import { randomBytes } from "node:crypto";
import { type ClientSession, MongoServerError, type ObjectId } from "mongodb";
import { z } from "zod";
import { nowIn } from "@/lib/dates";
import { getCollection, withTransaction } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import { objectId } from "@/lib/ids";
import { requirePermission } from "@/lib/permissions";
import { AppError } from "@/lib/result";
import type { TimeZone } from "@/lib/time-zones";
import {
  clockTime,
  optionalMapLink,
  optionalText,
  parseInput,
  text,
  upcomingDay,
} from "@/lib/validation";
import { removeEvent } from "@/modules/invitations/records";
import { closeAlbum } from "@/modules/photos/records";
import { unlinkEvent } from "@/modules/tasks/records";
import {
  inTurn,
  listWeddingsOn,
  readSharedDetails,
  saveSharedDetails,
  updateWedding,
} from "@/modules/weddings/weddings";
import {
  endAfterMove,
  isOver,
  isTooLong,
  MAX_HOURS,
  orderSteps,
  usableEnd,
} from "./times";
import {
  EVENT_TYPES,
  type EventDetails,
  type EventType,
  type SharedEventDetails,
  sharedDetails,
  type Step,
  type WeddingEvent,
} from "./types";

/**
 * The Wedding event's day, start time, venue and map link are empty here. The wedding
 * itself holds them, so the event and "Edit details" can never disagree.
 */
type EventRecord = EventDetails & {
  weddingId: ObjectId;
  type: EventType;
  schedule: Step[];
  /** In the event's QR code. Whoever has it can add photos, so only the Photos pages get it. */
  uploadToken: string;
  createdAt: Date;
  updatedAt: Date;
};

const events = () => getCollection<EventRecord>("events");

const MAX_STEPS = 50;

const eventDetails = (day: z.ZodType<string | null>) =>
  z
    .object({
      name: text(100),
      day,
      startTime: clockTime.nullable(),
      endTime: clockTime.nullable(),
      venue: optionalText(150),
      mapUrl: optionalMapLink,
      notes: optionalText(1000),
    })
    .superRefine(({ startTime, endTime }, context) => {
      const complain = (path: string, message: string) =>
        context.addIssue({ code: "custom", path: [path], message });
      if (endTime && !startTime) complain("startTime", "Add a start time too");
      if (endTime && endTime === startTime) {
        complain("endTime", "Choose a different time from the start");
      } else if (startTime && endTime && isTooLong(startTime, endTime)) {
        const message = `An event can last up to ${MAX_HOURS} hours. Check both times`;
        complain("endTime", message);
      }
    })
    // A time means nothing without a day.
    .transform((details) =>
      details.day ? details : { ...details, startTime: null, endTime: null },
    );

const newEvent = z.object({
  // Chosen by the browser, so sending the same form again can't add a second event.
  eventId: objectId,
  type: z.enum(EVENT_TYPES, "Choose one of these"),
});

// What a form started from. It is only ever compared with what is saved.
const openedText = z.string().nullable();
const openedShared = z.object({
  day: openedText,
  startTime: openedText,
  venue: openedText,
  mapUrl: openedText,
});
const openedEvent = z.object({
  opened: openedShared.extend({
    name: z.string(),
    endTime: openedText,
    notes: openedText,
  }),
});

const NOTHING_SHARED: SharedEventDetails = {
  day: null,
  startTime: null,
  venue: null,
  mapUrl: null,
};

const pickShared = ({ day, startTime, venue, mapUrl }: SharedEventDetails) => ({
  day,
  startTime,
  venue,
  mapUrl,
});

const pickDetails = (details: EventDetails): EventDetails => ({
  ...pickShared(details),
  name: details.name,
  endTime: details.endTime,
  notes: details.notes,
});

function isSame<T extends object>(one: T, other: T): boolean {
  return (Object.keys(one) as (keyof T)[]).every((key) => one[key] === other[key]);
}

const notFound = () =>
  new AppError("NOT_FOUND", "We couldn’t find that event. It may have been deleted.");

const changedByOther = () =>
  new AppError("CONFLICT", "Someone else changed these details. Nothing was saved.");

/** Every event of a wedding, in order. One without a day or time comes last. */
export async function getEvents(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<WeddingEvent[]> {
  const access = await requirePermission(userId, weddingId, "events");
  return (await readEvents(access.weddingId)).events;
}

/**
 * For the invitations module, which checks permission or the family's link first. It must
 * choose what a family may see, because these hold the team's notes.
 */
export async function readEvents(
  weddingId: ObjectId,
): Promise<{ events: WeddingEvent[]; timeZone: TimeZone }> {
  const [records, wedding] = await Promise.all([
    events().find({ weddingId }).sort({ createdAt: 1 }).toArray(),
    readSharedDetails(weddingId),
  ]);
  const shared = sharedDetails(wedding);
  const sortKey = ({ day, startTime }: WeddingEvent) =>
    `${day ?? "9999-99-99"} ${startTime ?? "99:99"}`;
  const all = records
    .map((record) => toEvent(record, shared))
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  return { events: all, timeZone: wedding.timeZone };
}

/** The next few events for the dashboard. One leaves the list once it is over. */
export async function getUpcomingEvents(
  userId: ObjectId,
  weddingId: ObjectId,
  now = new Date(),
): Promise<{ upcoming: WeddingEvent[]; hasEvents: boolean }> {
  const all = await getEvents(userId, weddingId);
  const { timeZone } = await readSharedDetails(weddingId);
  const localNow = nowIn(timeZone, now);
  return {
    upcoming: all.filter((event) => !isOver(event, localNow)).slice(0, 3),
    hasEvents: all.length > 0,
  };
}

/** For reminders: the weddings with an event on one of these days. */
export async function listWeddingsWithEvents(days: string[]): Promise<ObjectId[]> {
  const [own, weddingEvents] = await Promise.all([
    events().distinct("weddingId", { day: { $in: days } }),
    listWeddingsOn(days), // the Wedding event's day is kept in the wedding
  ]);
  const all = [...own, ...weddingEvents];
  return [...new Map(all.map((id) => [id.toHexString(), id])).values()];
}

const isUploadToken = (token: unknown): token is string =>
  typeof token === "string" && /^[\w-]{43}$/.test(token);

/** For the photos module: the event that a QR code belongs to, or `null` for a dead code. */
export async function findUploadEvent(
  token: unknown,
): Promise<{ weddingId: ObjectId; eventId: ObjectId; name: string } | null> {
  if (!isUploadToken(token)) return null;
  const record = await events().findOne(
    { uploadToken: token },
    { projection: { weddingId: 1, name: 1 } },
  );
  return (
    record && { weddingId: record.weddingId, eventId: record._id, name: record.name }
  );
}

/** For the photos module, in the transaction that starts an upload. */
export async function hasEvent(
  weddingId: ObjectId,
  eventId: ObjectId,
  transaction: ClientSession,
): Promise<boolean> {
  const found = await events().findOne(
    { _id: eventId, weddingId },
    { projection: { _id: 1 }, session: transaction },
  );
  return found !== null;
}

const uploadLink = (token: string) => new URL(`/u/${token}`, getEnv().APP_URL).href;

/** What each event's QR code opens, by event ID. Only for people who may manage photos. */
export async function getUploadLinks(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<Map<string, string>> {
  const access = await requirePermission(userId, weddingId, "photos");
  const found = await events()
    .find({ weddingId: access.weddingId }, { projection: { uploadToken: 1 } })
    .toArray();
  return new Map(
    found.map(({ _id, uploadToken }) => [_id.toHexString(), uploadLink(uploadToken)]),
  );
}

/**
 * Gives an event a new QR code. The old one stops working at once. `link` is the one the
 * person was looking at, so two people can't replace each other's new code unseen.
 */
export async function replaceEventQr(
  userId: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,
  input: unknown,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "photos");
  const { link } = parseInput(z.object({ link: z.string() }), input);
  const { matchedCount } = await events().updateOne(
    {
      _id: eventId,
      weddingId: access.weddingId,
      uploadToken: link.split("/").at(-1) ?? "",
    },
    { $set: { uploadToken: newUploadToken(), updatedAt: new Date() } },
  );
  if (matchedCount > 0) return;
  await readEvent(access.weddingId, eventId); // throws when the event is gone
  throw new AppError(
    "CONFLICT",
    "This event already has a newer QR code, so nothing was changed. The newer one is shown now.",
  );
}

const newUploadToken = () => randomBytes(32).toString("base64url");

/** For the tasks module, which checks permission first. */
export async function listEventIds(
  weddingId: ObjectId,
  transaction?: ClientSession,
): Promise<Set<string>> {
  const found = await events()
    .find({ weddingId }, { projection: { _id: 1 }, session: transaction })
    .toArray();
  return new Set(found.map(({ _id }) => _id.toHexString()));
}

export async function getEvent(
  userId: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,
): Promise<WeddingEvent> {
  const access = await requirePermission(userId, weddingId, "events");
  return readEvent(access.weddingId, eventId);
}

async function readEvent(
  weddingId: ObjectId,
  eventId: ObjectId,
  transaction?: ClientSession,
): Promise<WeddingEvent> {
  const record = await events().findOne(
    { _id: eventId, weddingId },
    { session: transaction },
  );
  if (!record) throw notFound();
  return toEvent(record, sharedDetails(await readSharedDetails(weddingId, transaction)));
}

/**
 * Adds an event. The Wedding event also changes the wedding's own date, time and venue.
 * Its form sends the ones it `opened` with, so it can't undo someone else's change.
 */
export async function createEvent(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<{ eventId: string }> {
  const access = await requirePermission(userId, weddingId, "events");
  const { eventId, type } = parseInput(newEvent, input);
  const isWedding = type === "wedding";
  const opened = isWedding
    ? parseInput(z.object({ opened: openedShared }), input).opened
    : NOTHING_SHARED;
  const { timeZone } = await readSharedDetails(access.weddingId);
  const details = parseInput(eventDetails(upcomingDay(timeZone, opened.day)), input);
  const now = new Date();

  const add = async (transaction: ClientSession) => {
    const sameId = await events().findOne(
      { _id: eventId, weddingId: access.weddingId },
      { session: transaction },
    );
    if (sameId) {
      // The form arrived again, because the first answer got lost on the way back.
      const saved = await readEvent(access.weddingId, eventId, transaction);
      if (isSame(pickDetails(saved), details)) return;
      throw new AppError(
        "INVALID_INPUT",
        "This event was already added. To change it, open it from the Events page.",
      );
    }
    if (isWedding) {
      const other = await events().findOne(
        { weddingId: access.weddingId, type },
        { session: transaction },
      );
      if (other) {
        const message =
          "Your Wedding event is already added. Choose “Your own” for another ceremony.";
        throw new AppError("INVALID_INPUT", message, { type: message });
      }
      const saved = sharedDetails(await readSharedDetails(access.weddingId, transaction));
      if (!isSame(saved, opened)) throw changedByOther();
      // Two Wedding events added at the same moment both write here, so MongoDB makes
      // one of them start again, and it then finds the other.
      await saveShared(access.weddingId, details, transaction);
    }
    await events().insertOne(
      {
        _id: eventId,
        weddingId: access.weddingId,
        type,
        ...details,
        ...(isWedding && NOTHING_SHARED),
        schedule: [],
        uploadToken: newUploadToken(),
        createdAt: now,
        updatedAt: now,
      },
      { session: transaction },
    );
  };

  try {
    await withTransaction(add);
  } catch (error) {
    const isDuplicate = error instanceof MongoServerError && error.code === 11000;
    if (!isDuplicate) throw error;
    throw new AppError("CONFLICT", "We couldn’t add the event. Please try again.");
  }
  return { eventId: eventId.toHexString() };
}

/**
 * Saves an event's details. `opened` holds the ones the form started from. If someone
 * else has changed them since, nothing is saved and this throws `CONFLICT`.
 */
export async function updateEvent(
  userId: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,
  input: unknown,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "events");
  const { opened } = parseInput(openedEvent, input);
  const { timeZone } = await readSharedDetails(access.weddingId);
  const day = upcomingDay(timeZone, opened.day);
  // A Wedding event stays undecided until someone chooses the date.
  const details = parseInput(eventDetails(opened.day ? day : day.nullable()), input);

  await withTransaction(async (transaction) => {
    const event = await readEvent(access.weddingId, eventId, transaction);
    const saved = pickDetails(event);
    if (isSame(saved, details)) return; // also when the same form arrives twice
    if (!isSame(saved, opened)) throw changedByOther();

    const isWedding = event.type === "wedding";
    if (isWedding) await saveShared(access.weddingId, details, transaction);
    await events().updateOne(
      { _id: eventId, weddingId: access.weddingId },
      {
        $set: { ...details, ...(isWedding && NOTHING_SHARED), updatedAt: new Date() },
      },
      { session: transaction },
    );
  });
}

/**
 * Saves "Edit details". That page has no end time, so the Wedding event's end is cleared
 * here when it no longer fits the new start.
 */
export async function updateWeddingAndEvent(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<{ clearedEndTime: boolean }> {
  const access = await requirePermission(userId, weddingId, "wedding");
  const readStart = async (transaction: ClientSession) =>
    sharedDetails(await readSharedDetails(access.weddingId, transaction)).startTime;

  return withTransaction(async (transaction) => {
    const oldStart = await readStart(transaction);
    await updateWedding(userId, access.weddingId, input, transaction);
    const newStart = await readStart(transaction);

    const weddingEvent = { weddingId: access.weddingId, type: "wedding" } as const;
    const event = await events().findOne(weddingEvent, { session: transaction });
    if (!event?.endTime || endAfterMove(oldStart, newStart, event.endTime)) {
      return { clearedEndTime: false };
    }
    await events().updateOne(
      weddingEvent,
      { $set: { endTime: null, updatedAt: new Date() } },
      { session: transaction },
    );
    // An end time that nobody could see is no news to them.
    return { clearedEndTime: usableEnd(oldStart, event.endTime) !== null };
  });
}

/**
 * Deletes an event and its timeline. The wedding keeps its own date, time and venue, and
 * the event's tasks stay without it. Invited families lose the event and their reply to it.
 * `seenReplies` is how many replies the person was told about. If there are more by now,
 * nothing is deleted and this throws `CONFLICT`, as it does while the event has photos.
 * Reminders need nothing more, because they are made from what is saved when they go out.
 */
export async function deleteEvent(
  userId: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,
  input: unknown,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "events");
  const { seenReplies } = parseInput(z.object({ seenReplies: z.int().min(0) }), input);
  // In turn, because an upload that starts at the same moment writes to the wedding too.
  await inTurn(access.weddingId, async (transaction) => {
    await closeAlbum(access.weddingId, eventId, transaction);
    await removeEvent(access.weddingId, eventId, seenReplies, transaction);
    await unlinkEvent(access.weddingId, eventId, transaction);
    await events().deleteOne(
      { _id: eventId, weddingId: access.weddingId },
      { session: transaction },
    );
  });
}

const stepId = objectId.transform((id) => id.toHexString());
const newStep = z.object({ id: stepId, time: clockTime, title: text(100) });
const openedStep = z.object({
  id: stepId,
  opened: z.object({ time: z.string(), title: z.string() }),
});

export async function addStep(
  userId: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,
  input: unknown,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "events");
  const step = parseInput(newStep, input);
  const { matchedCount } = await events().updateOne(
    {
      _id: eventId,
      weddingId: access.weddingId,
      "schedule.id": { $ne: step.id },
      [`schedule.${MAX_STEPS - 1}`]: { $exists: false },
    },
    { $push: { schedule: step }, $set: { updatedAt: new Date() } },
  );
  if (matchedCount > 0) return;

  const { schedule } = await readEvent(access.weddingId, eventId);
  const saved = schedule.find(({ id }) => id === step.id);
  if (saved && isSame(saved, step)) return; // the form arrived twice
  if (saved) {
    throw new AppError(
      "CONFLICT",
      "An earlier version of this step was already added. Change it in the list above.",
    );
  }
  throw new AppError("CONFLICT", `A timeline can have up to ${MAX_STEPS} steps.`);
}

export async function updateStep(
  userId: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,
  input: unknown,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "events");
  const { opened } = parseInput(openedStep, input);
  const step = parseInput(newStep, input);
  const { matchedCount } = await events().updateOne(
    {
      _id: eventId,
      weddingId: access.weddingId,
      schedule: { $elemMatch: { ...opened, id: step.id } },
    },
    { $set: { "schedule.$": step, updatedAt: new Date() } },
  );
  if (matchedCount > 0) return;

  const saved = await readStep(access.weddingId, eventId, step.id);
  if (!saved) {
    throw new AppError(
      "NOT_FOUND",
      "Someone else removed this step. Add it again if you still need it.",
    );
  }
  if (!isSame(saved, step)) throw stepChanged();
}

export async function removeStep(
  userId: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,
  input: unknown,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "events");
  const { id, opened } = parseInput(openedStep, input);
  await events().updateOne(
    { _id: eventId, weddingId: access.weddingId },
    { $pull: { schedule: { ...opened, id } }, $set: { updatedAt: new Date() } },
  );
  if (await readStep(access.weddingId, eventId, id)) throw stepChanged();
}

const stepChanged = () =>
  new AppError(
    "CONFLICT",
    "Someone else changed this step, so nothing was saved. The list shows their version. Try again to use yours.",
  );

async function readStep(weddingId: ObjectId, eventId: ObjectId, id: string) {
  const { schedule } = await readEvent(weddingId, eventId);
  return schedule.find((step) => step.id === id);
}

function saveShared(
  weddingId: ObjectId,
  { day, startTime, venue, mapUrl }: SharedEventDetails,
  transaction: ClientSession,
): Promise<void> {
  const shared = { weddingDate: day, startTime, venue, mapUrl };
  return saveSharedDetails(weddingId, shared, transaction);
}

function toEvent(
  record: EventRecord & { _id: ObjectId },
  shared: SharedEventDetails,
): WeddingEvent {
  const details = pickDetails(
    record.type === "wedding" ? { ...record, ...shared } : record,
  );
  const { startTime } = details;
  // Events saved before the length had a limit can hold an end that makes no sense.
  const endTime = usableEnd(startTime, details.endTime);
  return {
    ...details,
    endTime,
    id: record._id.toHexString(),
    type: record.type,
    schedule: orderSteps(record.schedule, startTime, endTime),
  };
}
