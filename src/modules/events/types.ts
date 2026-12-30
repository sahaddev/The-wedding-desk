import type { Wedding } from "@/modules/weddings/weddings";

/** The usual celebrations, in their usual order, and the name each starts with. */
export const EVENT_NAMES = {
  haldi: "Haldi",
  mehndi: "Mehndi",
  sangeet: "Sangeet",
  wedding: "Wedding",
  reception: "Reception",
  custom: "",
} as const;

export type EventType = keyof typeof EVENT_NAMES;

export const EVENT_TYPES = Object.keys(EVENT_NAMES) as [EventType, ...EventType[]];

/** What the event form asks. Days and times are the ones on the clock at the wedding. */
export type EventDetails = {
  name: string;
  /** Only the Wedding event can be without one, while the couple is undecided. */
  day: string | null;
  startTime: string | null;
  /** Before the start, it means the next day. */
  endTime: string | null;
  venue: string | null;
  mapUrl: string | null;
  notes: string | null; // for the team only
};

export type Step = { id: string; time: string; title: string };

export type WeddingEvent = EventDetails & {
  id: string;
  type: EventType;
  /** The day's timeline, in order. */
  schedule: Step[];
};

export type SharedEventDetails = Pick<
  EventDetails,
  "day" | "startTime" | "venue" | "mapUrl"
>;

/**
 * What the Wedding event shares with the wedding's own details. A time means nothing
 * without a day, so "Edit details" and the event both leave it out.
 */
export function sharedDetails({
  weddingDate,
  startTime,
  venue,
  mapUrl,
}: Pick<Wedding, "weddingDate" | "startTime" | "venue" | "mapUrl">): SharedEventDetails {
  return { day: weddingDate, startTime: weddingDate && startTime, venue, mapUrl };
}
