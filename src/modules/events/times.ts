import type { Step, WeddingEvent } from "./types";

/** Longer than this is almost always a mistake, such as 6:00 PM to 5:00 PM. */
export const MAX_HOURS = 16;

const DAY = 24 * 60;
const MAX_MINUTES = MAX_HOURS * 60;
const USUAL_MINUTES = 4 * 60; // for an event without an end time

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** Minutes from one time to the next time the clock shows the other. */
const minutesBetween = (from: string, to: string) =>
  (toMinutes(to) - toMinutes(from) + DAY) % DAY;

export const isTooLong = (start: string, end: string) =>
  minutesBetween(start, end) > MAX_MINUTES;

/** True when an event runs past midnight, such as from 6:00 PM to 1:00 AM. */
export const endsNextDay = (start: string | null, end: string | null) =>
  start !== null && end !== null && end < start;

/** The end time, unless it makes no sense with this start. */
export const usableEnd = (start: string | null, end: string | null) =>
  start && end && start !== end && !isTooLong(start, end) ? end : null;

/**
 * The end time after "Edit details" changes the Wedding event's start, or `null` when it
 * no longer fits: the start is gone, has moved past the end, or makes the event too long.
 */
export function endAfterMove(
  oldStart: string | null,
  newStart: string | null,
  oldEnd: string | null,
): string | null {
  const end = usableEnd(oldStart, oldEnd);
  if (!end || !newStart) return null;
  if (newStart === oldStart) return end;
  const movedPastEnd = !endsNextDay(oldStart, end) && newStart >= end;
  return movedPastEnd ? null : usableEnd(newStart, end);
}

/**
 * True for a step after midnight, such as a 5:30 AM Vidaai after a 7:00 PM wedding. After
 * an afternoon or evening start, that is every step before 9 AM. Later ones are more
 * often that day's preparations. A 4:00 AM wedding keeps its 3:30 AM step first.
 */
export function isNextDayStep(
  time: string,
  start: string | null,
  end: string | null,
): boolean {
  if (!start || time >= start) return false;
  if (end && endsNextDay(start, end) && time <= end) return true;
  return start >= "12:00" && time < "09:00" && !isTooLong(start, time);
}

/** Puts a timeline in order, with the steps after midnight last. */
export function orderSteps(
  steps: Step[],
  start: string | null,
  end: string | null,
): Step[] {
  const sortKey = ({ time }: Step) =>
    `${isNextDayStep(time, start, end) ? 1 : 0} ${time}`;
  return [...steps].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
}

/**
 * True from the moment an event starts, when families can't reply any more. `now` is the
 * time at the wedding. Without a start time, that is when its day has ended.
 */
export function hasStarted(
  { day, startTime }: Pick<WeddingEvent, "day" | "startTime">,
  now: string,
): boolean {
  if (!day) return false;
  return startTime ? now >= `${day}T${startTime}` : now.slice(0, 10) > day;
}

/**
 * True once an event is over. `now` is the time at the wedding, like `2027-02-14T17:30`.
 * Without an end time, an event lasts 4 hours, or until its last step if that is later.
 * Without a start time, it lasts all day.
 */
export function isOver(
  { day, startTime, endTime, schedule }: WeddingEvent,
  now: string,
): boolean {
  if (!day) return false;
  if (!startTime) return now.slice(0, 10) > day;
  const lastStep = schedule
    .filter(({ time }) => time >= startTime || isNextDayStep(time, startTime, endTime))
    .map(({ time }) => minutesBetween(startTime, time));
  const length = endTime
    ? minutesBetween(startTime, endTime)
    : Math.max(USUAL_MINUTES, ...lastStep);
  const end = new Date(Date.parse(`${day}T${startTime}:00Z`) + length * 60_000);
  return now >= end.toISOString().slice(0, 16);
}
