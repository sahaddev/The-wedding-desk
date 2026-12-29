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
