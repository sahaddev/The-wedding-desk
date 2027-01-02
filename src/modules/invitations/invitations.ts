import "server-only";
import { randomBytes } from "node:crypto";
import { type ClientSession, MongoServerError, ObjectId, type WithId } from "mongodb";
import { z } from "zod";
import { nowIn, todayIn } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { objectId } from "@/lib/ids";
import { requirePermission } from "@/lib/permissions";
import { phoneKey } from "@/lib/phone";
import { AppError } from "@/lib/result";
import type { TimeZone } from "@/lib/time-zones";
import { optionalEmail, parseInput, phoneNumber, text } from "@/lib/validation";
import { readEvents } from "@/modules/events/events";
import { hasStarted } from "@/modules/events/times";
import type { WeddingEvent } from "@/modules/events/types";
import { inTurn } from "@/modules/weddings/weddings";
import { type InvitationRecord, invitations } from "./records";
import { describeReminders, readEmailStatus } from "./status";
import { listNames, spellReply } from "./summary";
import type { Invitation, InvitationDetails, InvitedEvent, SeenReply } from "./types";

// The only design for now. The others come with the website's themes.
const DESIGN = "design-1";

// Marks for the writing direction and spaces without a width, which come along when a
// name is copied from another app. Joiners stay, because Indian scripts need them.
const PASTED_MARKS = /[\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;

const invitationDetails = z.object({
  familyName: text(100).transform((name) =>
    name.replace(PASTED_MARKS, "").trim().replace(/\s+/g, " "),
  ),
  phone: phoneNumber,
  email: optionalEmail,
  eventIds: z
    .array(
      objectId.transform((id) => id.toHexString()),
      "Choose at least one event",
    )
    .min(1, "Choose at least one event")
    .max(500, "Choose fewer events")
    .transform((ids) => [...new Set(ids)].sort()),
});

// What a form started from. It is only ever compared with what is saved.
const openedInvitation = z.object({
  opened: z.object({
    familyName: z.string(),
    phone: z.string(),
    email: z
      .string()
      .nullish()
      .transform((value) => value || null),
    eventIds: z.array(z.string()),
  }),
});

/** The replies the form knew about, so that one it never showed isn't deleted. */
const seenReplies = z.object({
  seenReplies: z
    .array(
      z.object({
        eventId: z.string(),
        status: z.enum(["coming", "not_coming"]),
        headcount: z.int(),
      }),
    )
    .max(500),
});

const isSame = (one: InvitationDetails, other: InvitationDetails) =>
  one.familyName === other.familyName &&
  one.phone === other.phone &&
  one.email === other.email &&
  [...one.eventIds].sort().join() === [...other.eventIds].sort().join();

const notFound = () =>
  new AppError("NOT_FOUND", "We couldn’t find that family. It may have been deleted.");

const newToken = () => randomBytes(32).toString("base64url");

/** Every family of a wedding by name, and the events they can be invited to. */
export async function getInvitations(
  userId: ObjectId,
  weddingId: ObjectId,
  now = new Date(),
): Promise<{ invitations: Invitation[]; events: InvitedEvent[] }> {
  const access = await requirePermission(userId, weddingId, "invitations");
  const [records, { events, timeZone }] = await Promise.all([
    invitations().find({ weddingId: access.weddingId }).toArray(),
    readEvents(access.weddingId),
  ]);
  const localNow = nowIn(timeZone, now);
  return {
    invitations: records
      .map((record) => toInvitation(record, events, timeZone, now))
      .sort((a, b) => a.familyName.localeCompare(b.familyName)),
    events: events.map((event) => ({
      id: event.id,
      name: event.name,
      day: event.day,
      isClosed: hasStarted(event, localNow),
    })),
  };
}

export async function getInvitation(
  userId: ObjectId,
  weddingId: ObjectId,
  invitationId: ObjectId,
): Promise<Invitation> {
  const access = await requirePermission(userId, weddingId, "invitations");
  return (await readInvitation(access.weddingId, invitationId)).invitation;
}

/** What deleting an event would take from families. */
export async function countEventReplies(
  userId: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,
): Promise<{ families: number; replies: number }> {
  const access = await requirePermission(userId, weddingId, "invitations");
  const mine = { weddingId: access.weddingId, eventIds: eventId };
  const [families, replies] = await Promise.all([
    invitations().countDocuments(mine),
    invitations().countDocuments({ ...mine, "replies.eventId": eventId }),
  ]);
  return { families, replies };
}

/** Adds a family with its own private link. Saving sends nothing to them. */
export async function createInvitation(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<Invitation> {
  const access = await requirePermission(userId, weddingId, "invitations");
  // Chosen by the browser, so sending the same form again can't add a second family.
  const { invitationId } = parseInput(z.object({ invitationId: objectId }), input);
  const details = parseInput(invitationDetails, input);

  const sameId = { _id: invitationId, weddingId: access.weddingId };
  if (!(await invitations().findOne(sameId, { projection: { _id: 1 } }))) {
    await checkEvents(access.weddingId, details.eventIds);
    const now = new Date();
    const eventIds = details.eventIds.map((id) => new ObjectId(id));
    try {
      await inTurn(access.weddingId, async (transaction) => {
        await checkNumberIsNew(sameId, details.phone, transaction);
        await invitations().insertOne(
          {
            ...sameId,
            familyName: details.familyName,
            phone: details.phone,
            email: details.email,
            eventIds,
            eventsAdded: eventIds.map((eventId) => ({ eventId, addedAt: now })),
            design: DESIGN,
            token: newToken(),
            replies: [],
            invitationEmail: { status: "not_sent", sendNumber: 0, updatedAt: now },
            createdAt: now,
            updatedAt: now,
          },
          { session: transaction },
        );
      });
    } catch (error) {
      if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
      if (!(await invitations().findOne(sameId, { projection: { _id: 1 } }))) {
        throw new AppError("CONFLICT", "We couldn’t add the family. Please try again.");
      }
    }
  }

  const { invitation } = await readInvitation(access.weddingId, invitationId);
  if (!isSame(invitation, details)) {
    throw new AppError(
      "INVALID_INPUT",
      "This family was already added. To change it, close this and open it from the list.",
    );
  }
  return invitation;
}

/**
 * Saves a family's details. `opened` holds the ones the form started from. If someone else
 * has changed them since, nothing is saved and this throws `CONFLICT`. Taking an event
 * away also removes the family's reply about it, but only one that is in `seenReplies`. If
 * the family has sent another meanwhile, nothing is saved, so the form can warn first.
 */
export async function updateInvitation(
  userId: ObjectId,
  weddingId: ObjectId,
  invitationId: ObjectId,
  input: unknown,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "invitations");
  const { opened } = parseInput(openedInvitation, input);
  const { seenReplies: seen } = parseInput(seenReplies, input);
  const details = parseInput(invitationDetails, input);
  const { record, invitation, events } = await readInvitation(
    access.weddingId,
    invitationId,
  );
  if (isSame(invitation, details)) return; // also when the same form arrives twice
  const changedByOther = () =>
    new AppError("CONFLICT", "Someone else changed this family. Nothing was saved.");
  if (!isSame(invitation, opened)) throw changedByOther();
  checkRepliesSeen(invitation, details.eventIds, seen, events);

  await checkEvents(access.weddingId, details.eventIds);
  const now = new Date();
  const eventIds = details.eventIds.map((id) => new ObjectId(id));
  const mine = { _id: invitationId, weddingId: access.weddingId };
  const save = (transaction?: ClientSession) =>
    invitations().updateOne(
      {
        ...mine,
        familyName: record.familyName,
        phone: record.phone,
        email: record.email,
        eventIds: record.eventIds,
        // The family can reply right after the check above.
        replies: {
          $not: {
            $elemMatch: {
              eventId: { $nin: eventIds },
              repliedAt: { $nin: record.replies.map(({ repliedAt }) => repliedAt) },
            },
          },
        },
      },
      {
        $set: {
          familyName: details.familyName,
          phone: details.phone,
          email: details.email,
          eventIds,
          eventsAdded: eventIds.map(
            (eventId) =>
              record.eventsAdded.find((added) => added.eventId.equals(eventId)) ?? {
                eventId,
                addedAt: now,
              },
          ),
          updatedAt: now,
        },
        // Not `$set`, so a reply that arrives at this moment isn't lost.
        $pull: { replies: { eventId: { $nin: eventIds } } },
      },
      { session: transaction },
    );
  // Families that already share a number can still change in other ways.
  const hasNewNumber = phoneKey(details.phone) !== phoneKey(opened.phone);
  const { matchedCount } = hasNewNumber
    ? await inTurn(access.weddingId, async (transaction) => {
        await checkNumberIsNew(mine, details.phone, transaction);
        return save(transaction);
      })
    : await save();
  if (matchedCount > 0) return;
  const { invitation: latest } = await readInvitation(access.weddingId, invitationId);
  if (isSame(latest, invitation)) {
    checkRepliesSeen(latest, details.eventIds, seen, events);
  }
  throw changedByOther();
}

function checkRepliesSeen(
  { replies }: Invitation,
  keptEventIds: string[],
  seen: SeenReply[],
  events: WeddingEvent[],
): void {
  const unseen = replies.filter(
    ({ eventId, status, headcount }) =>
      !keptEventIds.includes(eventId) &&
      !seen.some(
        (one) =>
          one.eventId === eventId && one.status === status && one.headcount === headcount,
      ),
  );
  if (unseen.length === 0) return;
  const news = unseen.map((reply) => {
    const name = events.find(({ id }) => id === reply.eventId)?.name ?? "an event";
    return `${name} (${spellReply(reply)})`;
  });
  const message = `This family has just replied about ${listNames(news)}. Nothing is saved yet. To delete that, save again`;
  throw new AppError("INVALID_INPUT", message, { eventIds: message });
}

/**
 * Gives a family a new link, and the old one stops working at once, also in an email.
 * `link` is the one the person saw, so two people can't replace it one after the other
 * without knowing.
 */
export async function replaceInvitationLink(
  userId: ObjectId,
  weddingId: ObjectId,
  invitationId: ObjectId,
  input: unknown,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "invitations");
  const { link } = parseInput(z.object({ link: z.string() }), input);
  const now = new Date();
  const { record, invitation } = await readInvitation(access.weddingId, invitationId);
  const { matchedCount } =
    invitation.link === link
      ? await invitations().updateOne(
          { _id: invitationId, weddingId: access.weddingId, token: record.token },
          {
            $set: {
              token: newToken(),
              // The link in an email sent before is dead, so they need a new email.
              "invitationEmail.status": "not_sent",
              "invitationEmail.updatedAt": now,
              updatedAt: now,
            },
          },
        )
      : { matchedCount: 0 };
  if (matchedCount === 0) {
    throw new AppError(
      "CONFLICT",
      "This family already has a newer link, so nothing was changed. The newer one is shown now.",
    );
  }
}

/** Deletes the family with its replies. Its link stops working at once. */
export async function deleteInvitation(
  userId: ObjectId,
  weddingId: ObjectId,
  invitationId: ObjectId,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "invitations");
  await invitations().deleteOne({ _id: invitationId, weddingId: access.weddingId });
}

async function readInvitation(
  weddingId: ObjectId,
  invitationId: ObjectId,
): Promise<{
  record: WithId<InvitationRecord>;
  invitation: Invitation;
  events: WeddingEvent[];
}> {
  const [record, { events, timeZone }] = await Promise.all([
    invitations().findOne({ _id: invitationId, weddingId }),
    readEvents(weddingId),
  ]);
  if (!record) throw notFound();
  return { record, invitation: toInvitation(record, events, timeZone), events };
}

async function checkEvents(weddingId: ObjectId, eventIds: string[]): Promise<void> {
  const { events } = await readEvents(weddingId);
  if (eventIds.every((id) => events.some((event) => event.id === id))) return;
  const message = "One of these events was deleted. Check the list and try again";
  throw new AppError("INVALID_INPUT", message, { eventIds: message });
}

async function checkNumberIsNew(
  { _id, weddingId }: { _id: ObjectId; weddingId: ObjectId },
  phone: string,
  transaction: ClientSession,
): Promise<void> {
  const others = await invitations()
    .find(
      { weddingId, _id: { $ne: _id } },
      { projection: { familyName: 1, phone: 1 }, session: transaction },
    )
    .toArray();
  const same = others.find((other) => phoneKey(other.phone) === phoneKey(phone));
  if (!same) return;
  const message = `You already have this number saved as ${same.familyName}`;
  throw new AppError("INVALID_INPUT", message, { phone: message });
}

/**
 * Leaves out events that no longer exist. A family added at the very moment an event is
 * deleted can still hold its ID.
 */
function toInvitation(
  record: WithId<InvitationRecord>,
  events: WeddingEvent[],
  timeZone: TimeZone,
  now = new Date(),
): Invitation {
  const invitedTo = events.filter(({ id }) =>
    record.eventIds.some((invited) => invited.equals(id)),
  );
  const eventIds = invitedTo.map(({ id }) => id);
  return {
    id: record._id.toHexString(),
    familyName: record.familyName,
    phone: record.phone,
    email: record.email,
    emailStatus: readEmailStatus(record, timeZone, now),
    reminders: describeReminders(record, invitedTo, timeZone, now),
    eventIds,
    link: new URL(`/i/${record.token}`, getEnv().APP_URL).href,
    replies: record.replies
      .map(({ eventId, status, headcount, repliedAt }) => ({
        eventId: eventId.toHexString(),
        status,
        headcount,
        repliedOn: todayIn(timeZone, repliedAt),
      }))
      .filter(({ eventId }) => eventIds.includes(eventId)),
  };
}
