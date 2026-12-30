import { formatClockTime, formatDay } from "@/lib/dates";
import { describeZone, type TimeZone } from "@/lib/time-zones";
import { hasVisibleText } from "@/lib/visible-text";
import type { WeddingDetails } from "@/modules/weddings/weddings";
import { readDetails, readField } from "../../answers";

export type DetailName = keyof WeddingDetails;

/** Every detail on the edit page, in the order the form asks for them. */
export const LABELS: Record<DetailName, string> = {
  brideName: "Bride’s name",
  groomName: "Groom’s name",
  weddingDate: "Wedding date",
  startTime: "Start time",
  timeZone: "Time zone",
  city: "City",
  venue: "Venue name",
  address: "Full address",
  mapUrl: "Google Maps link",
};

export const DETAIL_NAMES = Object.keys(LABELS) as DetailName[];

/** The names that can't be left empty. */
export const REQUIRED = ["brideName", "groomName", "weddingDate", "city"] as const;

export function readAllDetails(form: HTMLFormElement): WeddingDetails {
  const first = readDetails(form);
  const optional = (name: DetailName) => {
    // Forms send line breaks as two characters, but they are saved as one.
    const value = readField(form, name).replaceAll("\r\n", "\n");
    return hasVisibleText(value) ? value : null;
  };
  return {
    ...first,
    startTime: first.weddingDate === null ? null : optional("startTime"),
    timeZone: readField(form, "timeZone") as TimeZone,
    venue: optional("venue"),
    address: optional("address"),
    mapUrl: optional("mapUrl"),
  };
}

/** What someone did to a detail, like "entered 5:30 PM" or "cleared it". */
export function spellOut(name: DetailName, details: WeddingDetails, today: string) {
  const value = details[name];
  if (value === null)
    return name === "weddingDate" ? "chose “We haven’t decided yet”" : "cleared it";
  if (name === "weddingDate") return `entered ${formatDay(value)}`;
  if (name === "startTime") return `entered ${formatClockTime(value)}`;
  if (name === "timeZone") return `chose ${describeZone(details.timeZone, today)}`;
  return `entered “${value}”`;
}
