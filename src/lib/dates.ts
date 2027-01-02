import { HOME_TIME_ZONE, type TimeZone } from "./time-zones";

const INDIA_OFFSET = "+05:30"; // India has no daylight saving time
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** True for a real day like `2027-02-14`; false for `2027-02-30`. */
export function isCalendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** True for a real Indian date and time like `2027-02-14T10:30`. */
export function isIndianDateTime(value: string): boolean {
  const match = /^(.{10})T([01]\d|2[0-3]):[0-5]\d$/.exec(value);
  return match?.[1] !== undefined && isCalendarDay(match[1]);
}

/** `2027-02-14T10:30` in India becomes the matching UTC moment. */
export function indianDateTimeToUtc(value: string): Date {
  if (!isIndianDateTime(value)) throw new RangeError("Not a valid Indian date and time");
  return new Date(`${value}:00${INDIA_OFFSET}`);
}

/** A UTC moment becomes Indian time, like `2027-02-14T10:30`. */
export function utcToIndianDateTime(date: Date): string {
  return new Date(date.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 16);
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** `2027-02-14` and -2 become `2027-02-12`. */
export const addDays = (day: string, days: number) =>
  new Date(Date.parse(day) + days * DAY_IN_MS).toISOString().slice(0, 10);

/** Today in India, like `2027-02-14`. */
export function indianToday(now = new Date()): string {
  return utcToIndianDateTime(now).slice(0, 10);
}

/** How far ahead a wedding can be. It stops a mistyped year, such as 2207. */
export const WEDDING_YEARS_AHEAD = 5;

/** The last day a wedding date can be, like `2032-02-14`. */
export function latestWeddingDay(today = indianToday()): string {
  const day = `${Number(today.slice(0, 4)) + WEDDING_YEARS_AHEAD}${today.slice(4)}`;
  return isCalendarDay(day) ? day : day.replace("02-29", "02-28");
}

/** How far back a payment can be. It stops a mistyped year, such as 2006. */
export const PAYMENT_YEARS_BACK = 5;

/** The first day a payment can have, like `2022-02-14`. */
export function earliestPaymentDay(today: string): string {
  const day = `${Number(today.slice(0, 4)) - PAYMENT_YEARS_BACK}${today.slice(4)}`;
  return isCalendarDay(day) ? day : day.replace("02-29", "02-28");
}

const longDay = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** `2027-02-14` becomes `14 February 2027`. */
export function formatDay(day: string): string {
  return longDay.format(new Date(`${day}T00:00:00Z`));
}

const longMonth = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** `2027-02-14` becomes `February 2027`. */
export const formatMonth = (day: string) =>
  longMonth.format(new Date(`${day}T00:00:00Z`));

const shortMonth = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

/** `2027-02-14` becomes `Feb` and `14`. */
export function formatShortDay(day: string): [month: string, date: string] {
  const date = new Date(`${day}T00:00:00Z`);
  return [shortMonth.format(date), String(date.getUTCDate())];
}

const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "UTC" });

/** `2027-02-14` becomes `Sunday, 14 February 2027`. */
export function formatDayWithWeekday(day: string): string {
  return `${weekday.format(new Date(`${day}T00:00:00Z`))}, ${formatDay(day)}`;
}

const dayAndMonth = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** `2027-02-14` becomes `14 February`. */
export const formatDayAndMonth = (day: string) =>
  dayAndMonth.format(new Date(`${day}T00:00:00Z`));

/** True for a time like `17:30`. */
export const isClockTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** `17:30` becomes `5:30 PM`. */
export function formatClockTime(time: string): string {
  const hour = Number(time.slice(0, 2));
  return `${hour % 12 || 12}${time.slice(2)} ${hour < 12 ? "AM" : "PM"}`;
}

/**
 * `6:00 PM to 10:00 PM`, `6:00 PM` without an end, or `null` without a start. An end
 * after midnight adds `(next day)`. The zone's letters, like `IST`, are optional.
 */
export function formatTimes(
  start: string | null,
  end: string | null,
  zone?: string,
): string | null {
  if (!start) return null;
  const times = end
    ? `${formatClockTime(start)} to ${formatClockTime(end)}`
    : formatClockTime(start);
  return [times, zone, end && end < start && "(next\u00A0day)"].filter(Boolean).join(" ");
}

/** The date and time where the wedding is, like `2027-02-14T17:30`. */
export function nowIn(timeZone: TimeZone, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const read = (type: string) => parts.find((part) => part.type === type)?.value;
  const day = `${read("year")}-${read("month")}-${read("day")}`;
  return `${day}T${read("hour")}:${read("minute")}`;
}

/** Today where the wedding is, like `2027-02-14`. */
export const todayIn = (timeZone: TimeZone, now = new Date()) =>
  nowIn(timeZone, now).slice(0, 10);

/**
 * `46 days to go`, or `null` once the day has passed. Days change at midnight where the
 * wedding is, so an evening wedding in New York hasn't "passed" because India is ahead.
 */
export function countdown(
  day: string,
  timeZone: TimeZone = HOME_TIME_ZONE,
  now = new Date(),
): string | null {
  const days = (Date.parse(day) - Date.parse(todayIn(timeZone, now))) / DAY_IN_MS;
  if (days < 0) return null;
  if (days === 0) return "Today is the day";
  return days === 1 ? "1 day to go" : `${days.toLocaleString("en-IN")} days to go`;
}

/** The moment a day starts there, such as midnight in India. */
export function startOfDay(day: string, timeZone: TimeZone): Date {
  const midnight = Date.parse(`${day}T00:00:00Z`);
  let moment = midnight;
  // The second round is for a day close to when the clocks change.
  for (let round = 0; round < 2; round++) {
    const shown = Date.parse(`${nowIn(timeZone, new Date(moment))}:00Z`);
    moment += midnight - shown;
  }
  return new Date(moment);
}

/** When a wedding day starts and ends, in milliseconds, for a countdown that ticks. */
export type WeddingDaySpan = { startsAt: number; endsAt: number };

export function weddingDaySpan(day: string, timeZone: TimeZone): WeddingDaySpan {
  const nextDay = new Date(Date.parse(day) + DAY_IN_MS).toISOString().slice(0, 10);
  return {
    startsAt: startOfDay(day, timeZone).getTime(),
    endsAt: startOfDay(nextDay, timeZone).getTime(),
  };
}

/** The whole days, hours and minutes in between. A minute that has started still counts. */
export function splitTimeLeft(milliseconds: number) {
  const minutes = Math.ceil(milliseconds / 60_000);
  return {
    days: Math.floor(minutes / 1440),
    hours: Math.floor((minutes % 1440) / 60),
    minutes: minutes % 60,
  };
}
