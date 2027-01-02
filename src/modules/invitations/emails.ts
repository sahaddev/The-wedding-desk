import "server-only";
import { ObjectId, type WithId } from "mongodb";
import { z } from "zod";
import { addDays, nowIn } from "@/lib/dates";
import { requirePermission } from "@/lib/permissions";
import { countAttempt, uncountAttempt } from "@/lib/rate-limits";
import { AppError, logUnexpected } from "@/lib/result";
import { HOME_TIME_ZONE, type TimeZone, zoneLetters } from "@/lib/time-zones";
import { parseInput } from "@/lib/validation";
import { type FamilyOutcome, sendFamilyEmail } from "@/modules/email/email";
import {
  type EmailEvent,
  invitationEmail,
  reminderEmail,
} from "@/modules/email/family-messages";
import type { Couple } from "@/modules/email/messages";
import { listWeddingsWithEvents, readEvents } from "@/modules/events/events";
import { hasStarted } from "@/modules/events/times";
import type { WeddingEvent } from "@/modules/events/types";
import { readCoupleNames } from "@/modules/weddings/weddings";
import {
  type InvitationEmail,
  type InvitationRecord,
  invitations,
  type ReminderRecord,
} from "./records";
import {
  canKeepKey,
  isReminderTime,
  isStuck,
  isUnsure,
  REMINDER_DAYS,
  STUCK_AFTER_MS,
  wasAddedLate,
} from "./status";
import type { SendOutcome } from "./types";

// Protects one inbox from everyone, also from families in many different weddings.
const RECIPIENT_LIMIT = {
  max: 5,
  minutes: 24 * 60,
  message: "This email address has been sent enough invitations for now.",
};

const sendInput = z.object({
  /** What the person was looking at. */
  email: z.string(),
  version: z.string(),
});

const changedByOther = () =>
  new AppError(
    "CONFLICT",
    "Someone else has just sent this invitation or changed the family. Nothing was sent. The latest is shown now.",
  );

/**
 * Emails one family its invitation with the private link. Only the team's own click calls
 * this. Whoever is first takes the email by changing its record, so two clicks, two people
 * or a repeated request can't send it twice. `version` comes back changed for a next try.
 */
export async function sendInvitation(
  userId: ObjectId,
  weddingId: ObjectId,
  invitationId: ObjectId,
  input: unknown,
  /** `isRound`: one of many. It then refuses a family that could get the email twice. */
  { isRound = false, now = new Date() }: { isRound?: boolean; now?: Date } = {},
): Promise<{ outcome: SendOutcome; version: string }> {
  const access = await requirePermission(userId, weddingId, "invitations");
  const seen = parseInput(sendInput, input);
  const [record, { events, timeZone }, couple] = await Promise.all([
    invitations().findOne({ _id: invitationId, weddingId: access.weddingId }),
    readEvents(access.weddingId),
    readCoupleNames(access.weddingId),
  ]);
  if (!record) {
    throw new AppError(
      "NOT_FOUND",
      "We couldn’t find that family. It may have been deleted.",
    );
  }
  const to = record.email;
  const last = record.invitationEmail;
  if (!to || to !== seen.email || last.updatedAt.toISOString() !== seen.version) {
    throw changedByOther();
  }
  if (last.status === "sending" && !isStuck(last, now)) {
    throw new AppError("CONFLICT", "This invitation is being sent right now.");
  }
  const invitedTo = events.filter(({ id }) =>
    record.eventIds.some((invited) => invited.equals(id)),
  );
  if (invitedTo.length === 0) {
    throw new AppError("CONFLICT", "Choose an event for this family first.");
  }

  const keepsKey = canKeepKey(last, to, now);
  if (isRound && !keepsKey && last.to === to && isUnsure(last, now)) {
    throw new AppError("CONFLICT", "This family may have its invitation already.");
  }
  const sendNumber = keepsKey ? last.sendNumber : last.sendNumber + 1;
  const later = (time: Date) => new Date(Math.max(time.getTime(), Date.now()) + 1);
  const taken: InvitationEmail = {
    status: "sending",
    sendNumber,
    to,
    updatedAt: later(last.updatedAt),
    keyUsedAt: keepsKey ? last.keyUsedAt : now,
  };

  const limitKey = `invitation-to:${to}`;
  await countAttempt(limitKey, RECIPIENT_LIMIT);
  let isSpent = false;
  try {
    const { matchedCount } = await invitations().updateOne(
      {
        _id: record._id,
        weddingId: access.weddingId,
        email: to,
        token: record.token,
        eventIds: record.eventIds,
        "invitationEmail.updatedAt": last.updatedAt,
        "invitationEmail.status": last.status,
      },
      { $set: { invitationEmail: taken } },
    );
    if (matchedCount === 0) throw changedByOther();

    const localNow = nowIn(timeZone, now);
    const open = invitedTo.filter((event) => !hasStarted(event, localNow));
    const answer = await sendFamilyEmail(
      invitationEmail(
        { to, familyName: record.familyName, couple, token: record.token },
        (open.length > 0 ? open : invitedTo).map((event) => toEmail(event, timeZone)),
        open.length > 0,
      ),
      "invitation",
      `invitation-${record._id.toHexString()}-${sendNumber}`,
    );
    // A refusal now says nothing about the earlier try, which may have gone out.
    const outcome = answer === "failed" && keepsKey ? "unsure" : answer;
    isSpent = outcome === "sent" || outcome === "unsure";
    const updatedAt = later(taken.updatedAt);
    await invitations().updateOne(
      // Not if a report from Resend, or a new link, came in between.
      {
        _id: record._id,
        "invitationEmail.status": "sending",
        "invitationEmail.updatedAt": taken.updatedAt,
      },
      {
        $set: { invitationEmail: { ...after(outcome, last, taken), updatedAt } },
      },
    );
    return { outcome, version: updatedAt.toISOString() };
  } finally {
    if (!isSpent) await uncountAttempt(limitKey).catch(logUnexpected);
  }
}

function after(
  outcome: FamilyOutcome,
  last: InvitationEmail,
  taken: InvitationEmail,
): InvitationEmail {
  // Nothing went out, so everything stays as it was before.
  if (outcome === "limit" || outcome === "month_limit") {
    return last.status === "sending" ? { ...last, status: "unsure" } : last;
  }
  return { ...taken, status: outcome, ...(outcome === "sent" && { sentAt: new Date() }) };
}

const toEmail = (event: WeddingEvent, timeZone: TimeZone): EmailEvent => ({
  name: event.name,
  day: event.day,
  startTime: event.startTime,
  zone:
    event.day && timeZone !== HOME_TIME_ZONE ? zoneLetters(timeZone, event.day) : null,
  venue: event.venue,
  mapUrl: event.mapUrl,
});

const MOST_ATTEMPTS = 5;

export type ReminderRun = { sent: number; failed: number; isLimitReached: boolean };

/**
 * Sends the reminders that are due now. It can run as often as it likes, also twice at
 * once: each reminder is taken by writing it into the family's record first. What fails,
 * or doesn't fit before `stopAt`, is tried again by the next run on the same day.
 */
export async function sendDueReminders(
  now = new Date(),
  stopAt = Date.now() + 45_000,
): Promise<ReminderRun> {
  const run: ReminderRun = { sent: 0, failed: 0, isLimitReached: false };
  // Today can be yesterday or tomorrow where the wedding is.
  const today = now.toISOString().slice(0, 10);
  const days = [-1, 0, 1].map((shift) => addDays(today, REMINDER_DAYS + shift));
  for (const weddingId of await listWeddingsWithEvents(days)) {
    try {
      await remindWedding(weddingId, now, stopAt, run);
    } catch (error) {
      logUnexpected(error); // the other weddings still get theirs
    }
    if (run.isLimitReached || Date.now() >= stopAt) break;
  }
  return run;
}

async function remindWedding(
  weddingId: ObjectId,
  now: Date,
  stopAt: number,
  run: ReminderRun,
): Promise<void> {
  const { events, timeZone } = await readEvents(weddingId);
  const localNow = nowIn(timeZone, now);
  for (const { id, day } of events) {
    if (!day || !isReminderTime(day, localNow)) continue;
    const eventId = new ObjectId(id);
    const families = await invitations()
      .find({ weddingId, eventIds: eventId, email: { $ne: null } })
      .toArray();
    for (const family of families) {
      if (Date.now() >= stopAt) return;
      if (isReminded(family, eventId, day)) continue;
      if (wasAddedLate(family, { id, day }, timeZone)) continue;
      // Again for each family, because someone can change the event during a long run.
      const latest = await readEvents(weddingId);
      const event = latest.events.find((one) => one.id === id);
      if (event?.day !== day || latest.timeZone !== timeZone) break;
      const couple = await readCoupleNames(weddingId);
      const outcome = await remindFamily(family, event, { couple, timeZone, day });
      if (outcome === "sent") run.sent++;
      else if (outcome === "limit" || outcome === "month_limit") {
        run.isLimitReached = true;
        return;
      } else if (outcome) run.failed++;
    }
  }
}

/** Whether this address has had the reminder, or Resend said that it can't be reached. */
const isReminded = (family: InvitationRecord, eventId: ObjectId, day: string) =>
  family.reminders?.some(
    (one) =>
      one.eventId.equals(eventId) &&
      one.day === day &&
      one.to === family.email &&
      ["sent", "lost"].includes(one.status),
  );

async function remindFamily(
  { _id, email }: WithId<InvitationRecord>,
  event: WeddingEvent,
  { couple, timeZone, day }: { couple: Couple; timeZone: TimeZone; day: string },
): Promise<FamilyOutcome | null> {
  if (!email) return null;
  const eventId = new ObjectId(event.id);
  const taken = await takeReminder(_id, { eventId, day, to: email });
  if (!taken) return null; // another run has it, or the family changed
  const { familyName, token, replies } = taken.family;
  const reply = replies.find((one) => one.eventId.equals(eventId)) ?? null;
  const outcome = await sendFamilyEmail(
    reminderEmail(
      { to: email, familyName, couple, token },
      toEmail(event, timeZone),
      reply,
    ),
    "reminder",
    `reminder-${_id.toHexString()}-${taken.id.toHexString()}`,
  );
  const isLimit = outcome === "limit" || outcome === "month_limit";
  await invitations().updateOne(
    { _id, reminders: { $elemMatch: { id: taken.id, status: "sending" } } },
    {
      $set: {
        "reminders.$.status": isLimit ? "waiting" : outcome,
        "reminders.$.updatedAt": new Date(),
      },
      // Waiting for the limit isn't a failed try.
      ...(isLimit && { $inc: { "reminders.$.attempts": -1 } }),
    },
  );
  return outcome;
}

/** Notes that a reminder is being sent, and returns the family, if nobody else has it. */
async function takeReminder(
  _id: ObjectId,
  which: Pick<ReminderRecord, "eventId" | "day" | "to">,
): Promise<{ id: ObjectId; family: WithId<InvitationRecord> } | null> {
  const now = new Date();
  const family = { _id, email: which.to, eventIds: which.eventId };
  const id = new ObjectId();
  const first = await invitations().findOneAndUpdate(
    { ...family, reminders: { $not: { $elemMatch: which } } },
    {
      $push: {
        reminders: { ...which, id, status: "sending", attempts: 1, updatedAt: now },
      },
    },
    { returnDocument: "after" },
  );
  if (first) return { id, family: first };
  const again = await invitations().findOneAndUpdate(
    {
      ...family,
      reminders: {
        $elemMatch: {
          ...which,
          attempts: { $lt: MOST_ATTEMPTS },
          $or: [
            { status: { $in: ["failed", "unsure", "waiting"] } },
            {
              status: "sending",
              updatedAt: { $lt: new Date(now.getTime() - STUCK_AFTER_MS) },
            },
          ],
        },
      },
    },
    {
      $set: { "reminders.$[mine].status": "sending", "reminders.$[mine].updatedAt": now },
      $inc: { "reminders.$[mine].attempts": 1 },
    },
    {
      // Not `reminders.$`: the filter also matches in `eventIds`, and MongoDB could take
      // the position from there.
      arrayFilters: [
        { "mine.eventId": which.eventId, "mine.day": which.day, "mine.to": which.to },
      ],
      returnDocument: "after",
    },
  );
  const mine = again?.reminders?.find(
    ({ eventId, day, to }) =>
      eventId.equals(which.eventId) && day === which.day && to === which.to,
  );
  return again && mine ? { id: mine.id, family: again } : null;
}

/** Notes that an email didn't arrive, such as at an address that doesn't exist. */
export async function noteLostEmail(key: string): Promise<void> {
  const invitation = /^invitation-([0-9a-f]{24})-(\d{1,9})$/.exec(key);
  if (invitation) {
    await invitations().updateOne(
      {
        _id: new ObjectId(invitation[1]),
        "invitationEmail.sendNumber": Number(invitation[2]),
        "invitationEmail.status": { $in: ["sending", "sent", "unsure"] },
      },
      {
        $set: {
          "invitationEmail.status": "failed",
          "invitationEmail.updatedAt": new Date(),
        },
      },
    );
    return;
  }
  const reminder = /^reminder-([0-9a-f]{24})-([0-9a-f]{24})$/.exec(key);
  if (!reminder) return;
  await invitations().updateOne(
    {
      _id: new ObjectId(reminder[1]),
      "reminders.id": new ObjectId(reminder[2]),
    },
    { $set: { "reminders.$.status": "lost", "reminders.$.updatedAt": new Date() } },
  );
}
