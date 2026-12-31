import "server-only";
import { z } from "zod";
import { countdown, nowIn } from "@/lib/dates";
import { objectId } from "@/lib/ids";
import { countAttempt } from "@/lib/rate-limits";
import { AppError } from "@/lib/result";
import { HOME_TIME_ZONE, zoneLetters } from "@/lib/time-zones";
import { parseInput } from "@/lib/validation";
import { readEvents } from "@/modules/events/events";
import { hasStarted, isNextDayStep } from "@/modules/events/times";
import { readCoupleDetails } from "@/modules/weddings/weddings";
import { type InvitationRecord, invitations } from "./records";
import { type FamilyPage, MAX_PEOPLE, type Reply, type ReplyStatus } from "./types";

// These pages open without an account. The token is the only key, so everything here
// starts from it, and nothing is read from an ID that the browser sends.

const isToken = (token: unknown): token is string =>
  typeof token === "string" && /^[\w-]{43}$/.test(token);

const findByToken = async (token: unknown) =>
  isToken(token) ? invitations().findOne({ token }) : null;

/** A family's own invitation, or `null` when the link was replaced or never existed. */
export async function getFamilyPage(
  token: string,
  now = new Date(),
): Promise<FamilyPage | null> {
  const record = await findByToken(token);
  if (!record) return null;
  const [couple, { events, timeZone }] = await Promise.all([
    readCoupleDetails(record.weddingId),
    readEvents(record.weddingId),
  ]);
  const localNow = nowIn(timeZone, now);
  return {
    familyName: record.familyName,
    brideName: couple.brideName,
    groomName: couple.groomName,
    weddingDate: couple.weddingDate,
    city: couple.city,
    countdown: couple.weddingDate && countdown(couple.weddingDate, timeZone, now),
    events: events
      .filter(({ id }) => record.eventIds.some((invited) => invited.equals(id)))
      .map((event) => {
        const { id, name, day, startTime, endTime, venue, mapUrl, schedule } = event;
        const reply = record.replies.find(({ eventId }) => eventId.equals(id));
        const isAbroad = timeZone !== HOME_TIME_ZONE;
        return {
          id,
          name,
          day,
          startTime,
          endTime,
          zone: isAbroad && day ? zoneLetters(timeZone, day) : null,
          venue,
          mapUrl,
          schedule: schedule.map(({ time, title }) => ({
            time,
            title,
            isNextDay: isNextDayStep(time, startTime, endTime),
          })),
          reply: reply ? { status: reply.status, headcount: reply.headcount } : null,
          isClosed: hasStarted(event, localNow),
        };
      }),
  };
}

const HOW_MANY = "Enter how many people are coming";

const rsvpInput = z.object({
  eventId: objectId,
  /** What the family was looking at, so nobody accepts a date they haven't seen. */
  day: z.string().nullable(),
  startTime: z.string().nullable(),
  /** The reply they were looking at, because a whole family can share one link. */
  seenReply: z
    .object({ status: z.enum(["coming", "not_coming"]), headcount: z.int() })
    .nullable(),
  answer: z.discriminatedUnion(
    "status",
    [
      z.object({
        status: z.literal("coming"),
        headcount: z
          .int(HOW_MANY)
          .min(1, HOW_MANY)
          .max(MAX_PEOPLE, `Enter ${MAX_PEOPLE} people or fewer`),
      }),
      z.object({ status: z.literal("not_coming") }),
    ],
    "Choose Coming or Not coming",
  ),
});

const deadLink = () =>
  new AppError(
    "LINK_EXPIRED",
    "This link no longer works. Please ask the family for a new one.",
  );

const replyChanged = () =>
  new AppError(
    "CONFLICT",
    "Your family’s reply has just changed, so this one wasn’t sent. To replace it, send yours again.",
  );

type Answer = Pick<Reply, "status" | "headcount">;
const isSame = (one: Answer | null | undefined, other: Answer | null | undefined) =>
  one?.status === other?.status && one?.headcount === other?.headcount;

const notInvited = () =>
  new AppError("NOT_FOUND", "This event is no longer part of your invitation.");

/** Saves or changes a family's reply about one event, until that event starts. */
export async function submitRsvp(
  token: unknown,
  input: unknown,
  now = new Date(),
): Promise<void> {
  const record = await findByToken(token);
  if (!record) throw deadLink();
  // By invitation, so one family can't use up another's tries. The token stays out of it.
  await countAttempt(`rsvp:${record._id.toHexString()}`, {
    max: 60,
    minutes: 60,
    message: "This reply was changed too many times.",
  });

  const { eventId, day, startTime, seenReply, answer } = parseInput(rsvpInput, input);
  const { events, timeZone } = await readEvents(record.weddingId);
  const event = events.find(({ id }) => id === eventId.toHexString());
  if (!event || !record.eventIds.some((id) => id.equals(eventId))) throw notInvited();
  if (hasStarted(event, nowIn(timeZone, now))) {
    throw new AppError("CONFLICT", "Replies for this event are closed.");
  }
  if (event.day !== day || event.startTime !== startTime) {
    throw new AppError(
      "CONFLICT",
      "The date or time of this event has changed. Please check it, then send your reply again.",
    );
  }

  const status: ReplyStatus = answer.status;
  const headcount = answer.status === "coming" ? answer.headcount : 0;
  const reply = { eventId, status, headcount, repliedAt: now };
  const findReply = ({ replies }: InvitationRecord) =>
    replies.find((one) => one.eventId.equals(eventId));
  const earlier = findReply(record);
  if (isSame(earlier, reply)) return; // the same answer arrived twice
  if (!isSame(earlier, seenReply)) throw replyChanged();

  // One update, so two replies at the same moment can't both stay. It checks the link, the
  // event and the earlier reply again, because someone may have just changed one of them.
  const { matchedCount } = await invitations().updateOne(
    {
      _id: record._id,
      token: record.token,
      eventIds: eventId,
      replies: earlier
        ? {
            $elemMatch: {
              eventId,
              repliedAt: earlier.repliedAt,
              status: earlier.status,
              headcount: earlier.headcount,
            },
          }
        : { $not: { $elemMatch: { eventId } } },
    },
    [
      {
        $set: {
          replies: {
            $concatArrays: [
              {
                $filter: {
                  input: "$replies",
                  cond: { $ne: ["$$this.eventId", eventId] },
                },
              },
              [reply],
            ],
          },
          updatedAt: now,
        },
      },
    ],
  );
  if (matchedCount > 0) return;
  const latest = await findByToken(token);
  if (!latest) throw deadLink();
  if (!latest.eventIds.some((id) => id.equals(eventId))) throw notInvited();
  if (!isSame(findReply(latest), reply)) throw replyChanged();
}
