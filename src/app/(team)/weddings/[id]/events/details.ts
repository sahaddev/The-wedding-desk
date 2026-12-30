import { formatClockTime, formatDay } from "@/lib/dates";
import { hasVisibleText } from "@/lib/visible-text";
import {
  EVENT_NAMES,
  type EventDetails,
  type EventType,
  type SharedEventDetails,
} from "@/modules/events/types";
import { readField } from "../../answers";

/** Every detail on the event form, in the order it asks for them. */
export const LABELS: Record<keyof EventDetails, string> = {
  name: "Event name",
  day: "Date",
  startTime: "Start time",
  endTime: "End time",
  venue: "Venue",
  mapUrl: "Google Maps link",
  notes: "Notes",
};

export const DETAIL_NAMES = Object.keys(LABELS) as (keyof EventDetails)[];

export function readEventDetails(form: HTMLFormElement): EventDetails {
  const optional = (name: keyof EventDetails) => {
    // Forms send line breaks as two characters, but they are saved as one.
    const value = readField(form, name).replaceAll("\r\n", "\n");
    return hasVisibleText(value) ? value : null;
  };
  return {
    name: readField(form, "name"),
    day: optional("day"),
    startTime: optional("startTime"),
    endTime: optional("endTime"),
    venue: optional("venue"),
    mapUrl: optional("mapUrl"),
    notes: optional("notes"),
  };
}

/** What a new event starts with. The Wedding event starts from the wedding's details. */
export function suggest(type: EventType, wedding: SharedEventDetails): EventDetails {
  const empty = { day: null, startTime: null, venue: null, mapUrl: null };
  return {
    ...(type === "wedding" ? wedding : empty),
    name: EVENT_NAMES[type],
    endTime: null,
    notes: null,
  };
}

/** What someone did to a detail, like "entered 5:30 PM" or "cleared it". */
export function spellOut(name: keyof EventDetails, details: EventDetails): string {
  const value = details[name];
  if (value === null) return "cleared it";
  if (name === "day") return `entered ${formatDay(value)}`;
  if (name === "startTime" || name === "endTime") {
    return `entered ${formatClockTime(value)}`;
  }
  return `entered “${value}”`;
}
