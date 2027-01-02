import "server-only";
import {
  addDays,
  formatDayAndMonth,
  formatDayWithWeekday,
  nowIn,
  todayIn,
} from "@/lib/dates";
import { HOME_TIME_ZONE, type TimeZone, zoneLetters } from "@/lib/time-zones";
import type { WeddingEvent } from "@/modules/events/types";
import type { InvitationEmail, InvitationRecord, ReminderRecord } from "./records";
import type { EmailStatus, Reminder } from "./types";

/** After this long, a send that never finished is over. Its server must have stopped. */
export const STUCK_AFTER_MS = 2 * 60_000;

/** True when a try began, and its server stopped before noting what became of it. */
export const isStuck = (
  { status, updatedAt }: { status: string; updatedAt: Date },
  now: Date,
) => status === "sending" && now.getTime() - updatedAt.getTime() > STUCK_AFTER_MS;

/** True when nobody knows if the last email went out. */
export const isUnsure = (last: InvitationEmail, now: Date) =>
  last.status === "unsure" || isStuck(last, now);

// Resend remembers a key for 24 hours. A little less, so a try can't just miss it.
const KEY_LASTS_MS = 23 * 60 * 60_000;

/** Whether a new try can have the last one's key, which makes a second email impossible. */
export const canKeepKey = (last: InvitationEmail, to: string, now: Date) =>
  last.to === to &&
  isUnsure(last, now) &&
  last.keyUsedAt !== undefined &&
  now.getTime() - last.keyUsedAt.getTime() < KEY_LASTS_MS;

export function readEmailStatus(
  { email, invitationEmail: last }: InvitationRecord,
  timeZone: TimeZone,
  now: Date,
): EmailStatus {
  const version = last.updatedAt.toISOString();
  const show = (state: EmailStatus["state"], sentOn: string | null = null) => ({
    state,
    sentOn,
    isRetrySafe: state !== "unsure" || canKeepKey(last, email ?? "", now),
    version,
  });
  if (!email) return show("no_address");
  if (last.status === "not_sent" || last.to !== email) return show("not_sent");
  if (last.status === "sent") {
    return show("sent", todayIn(timeZone, last.sentAt ?? last.updatedAt));
  }
  if (isUnsure(last, now)) return show("unsure");
  return show(last.status === "sending" ? "sending" : "failed");
}

/** When reminders start, on the clock where the wedding is. */
const REMINDER_TIME = "09:00";
export const REMINDER_DAYS = 2;

/** Like `2027-02-12T09:00`, for an event on the 14th. */
const reminderMoment = (day: string) =>
  `${addDays(day, -REMINDER_DAYS)}T${REMINDER_TIME}`;

/**
 * True from 9 AM until midnight, 2 days before the event. After that, "in 2 days" would
 * be wrong. `localNow` is the time at the wedding.
 */
export const isReminderTime = (day: string, localNow: string) =>
  localNow >= reminderMoment(day) &&
  localNow.slice(0, 10) === addDays(day, -REMINDER_DAYS);

/** True for a family that was added to the event once its reminders had started. */
export function wasAddedLate(
  { eventsAdded }: InvitationRecord,
  event: { id: string; day: string },
  timeZone: TimeZone,
): boolean {
  const added = eventsAdded.find(({ eventId }) => eventId.equals(event.id));
  return Boolean(added && nowIn(timeZone, added.addedAt) >= reminderMoment(event.day));
}

const UNSURE = "Not sure it was sent";

const RESULTS: Partial<Record<ReminderRecord["status"], string>> = {
  sent: "Sent",
  lost: "Couldn’t send",
  failed: "Couldn’t send",
  unsure: UNSURE,
  waiting: "Waiting: the email limit is reached",
};

/** What the team sees about the reminder for each event a family is invited to. */
export function describeReminders(
  record: InvitationRecord,
  invitedTo: WeddingEvent[],
  timeZone: TimeZone,
  now: Date,
): Reminder[] {
  const localNow = nowIn(timeZone, now);
  return invitedTo.map(({ id, day }) => {
    const say = (text: string) => ({ eventId: id, text });
    if (!day) return say("Goes out 2 days before, once the date is decided");
    const moment = reminderMoment(day);
    const isOpen = isReminderTime(day, localNow);
    const about = (record.reminders ?? []).filter(
      (reminder) => reminder.day === day && reminder.eventId.equals(id),
    );
    // A new address still gets its own today. After that, the last one says what happened.
    const mine =
      about.find(({ to }) => to === record.email) ??
      (isOpen && record.email ? undefined : about.at(-1));
    // A reminder that waited for the limit all day never went out.
    const result = mine && (mine.status !== "waiting" || isOpen) && RESULTS[mine.status];
    if (result) return say(result);
    if (mine?.status === "sending" && !isOpen) return say(UNSURE);
    if (localNow >= moment && wasAddedLate(record, { id, day }, timeZone)) {
      return say("No reminder: invited less than 2 days before");
    }
    if (!record.email) return say("No email address");
    if (isOpen) return say("Goes out today");
    if (localNow >= moment) return say("No reminder was sent");
    const sendDay = moment.slice(0, 10);
    const weekday = formatDayWithWeekday(sendDay).split(",")[0];
    const zone = timeZone === HOME_TIME_ZONE ? "" : ` ${zoneLetters(timeZone, sendDay)}`;
    return say(`Goes out ${weekday} ${formatDayAndMonth(sendDay)}, 9 AM${zone}`);
  });
}
