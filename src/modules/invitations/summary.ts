import { formatDayAndMonth } from "@/lib/dates";
import type { EmailStatus, Invitation, InvitedEvent, Reply } from "./types";

type Replies = Pick<Invitation, "eventIds" | "replies">;

/** The events a family is invited to, each with its reply. */
export function matchReplies(
  { eventIds, replies }: Replies,
  events: InvitedEvent[],
): { event: InvitedEvent; reply: Reply | null }[] {
  return events
    .filter(({ id }) => eventIds.includes(id))
    .map((event) => ({
      event,
      reply: replies.find(({ eventId }) => eventId === event.id) ?? null,
    }));
}

export type ReplySummary = {
  text: string;
  /** `waiting` while the family can still answer something. */
  state: "replied" | "waiting" | "none";
};

export function summarize(family: Replies, events: InvitedEvent[]): ReplySummary {
  const all = matchReplies(family, events);
  if (all.length === 0) return { text: "Not invited to any event", state: "none" };
  const answers = all.flatMap(({ reply }) => reply ?? []);
  const isWaiting = all.some(({ event, reply }) => !reply && !event.isClosed);
  if (answers.length === 0) {
    return isWaiting
      ? { text: "Waiting for reply", state: "waiting" }
      : { text: "Didn’t reply", state: "none" };
  }
  const state = isWaiting ? "waiting" : "replied";
  if (answers.length < all.length) {
    return { text: `Replied to ${answers.length} of ${all.length}`, state };
  }
  const coming = answers.filter(({ status }) => status === "coming").length;
  if (coming === 0) return { text: "Not coming", state };
  if (coming < all.length) return { text: `Coming to ${coming} of ${all.length}`, state };
  if (all.length === 1) return { text: "Coming", state };
  return { text: all.length === 2 ? "Coming to both" : `Coming to all ${coming}`, state };
}

export type EventTotals = { invited: number; people: number; missing: number };

/** `missing` counts the families that haven't answered about this event. */
export function countReplies(eventId: string, families: Replies[]): EventTotals {
  const invited = families.filter(({ eventIds }) => eventIds.includes(eventId));
  const replies = invited.flatMap((family) =>
    family.replies.filter((reply) => reply.eventId === eventId),
  );
  return {
    invited: invited.length,
    people: replies.reduce((sum, { headcount }) => sum + headcount, 0),
    missing: invited.length - replies.length,
  };
}

/**
 * `replied` counts the families with nothing left to answer, and `partly` the ones that
 * have answered about some events only.
 */
export function countReplied(families: Replies[], events: InvitedEvent[]) {
  const states = families.map((family) => ({
    state: summarize(family, events).state,
    hasAnswered: matchReplies(family, events).some(({ reply }) => reply),
  }));
  return {
    replied: states.filter(({ state }) => state === "replied").length,
    partly: states.filter(({ state, hasAnswered }) => state === "waiting" && hasAnswered)
      .length,
  };
}

/** Like `4 families invited, 1 has replied and 2 have replied to some events.` */
export function describeReplies(families: Replies[], events: InvitedEvent[]): string {
  const { replied, partly } = countReplied(families, events);
  if (families.length === 1) {
    const all = replied === 1 ? "and they have replied" : "no reply yet";
    return `1 family invited, ${partly === 1 ? "and they have replied to some events" : all}.`;
  }
  const have = (count: number) => `${count} ${count === 1 ? "has" : "have"} replied`;
  const parts = [
    replied > 0 && have(replied),
    partly > 0 && `${have(partly)} to some events`,
  ].filter(Boolean);
  return `${families.length} families invited, ${parts.join(" and ") || "none have replied"}.`;
}

/** Whether a family can still send or change a reply. */
export const canReply = (family: Replies, events: InvitedEvent[]) =>
  matchReplies(family, events).some(({ event }) => !event.isClosed);

/** Like `coming, 12 people`. */
export const spellReply = ({ status, headcount }: Pick<Reply, "status" | "headcount">) =>
  status === "coming"
    ? `coming, ${headcount === 1 ? "1 person" : `${headcount} people`}`
    : "not coming";

/** Like `Haldi, Sangeet and Wedding`. */
export const listNames = (names: string[]) => new Intl.ListFormat("en-GB").format(names);

/** Like `Email sent, 20 January`. */
export const spellEmailStatus = ({ state, sentOn }: EmailStatus) =>
  state === "sent" && sentOn
    ? `Email sent, ${formatDayAndMonth(sentOn)}`
    : {
        sent: "Email sent",
        failed: "Couldn’t send",
        unsure: "Not sure it was sent",
        sending: "Being sent",
        not_sent: "Not emailed yet",
        no_address: "No email address",
      }[state];
