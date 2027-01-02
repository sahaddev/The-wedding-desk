import "server-only";
import { z } from "zod";
import {
  earliestPaymentDay,
  indianDateTimeToUtc,
  isCalendarDay,
  isClockTime,
  isIndianDateTime,
  latestWeddingDay,
  PAYMENT_YEARS_BACK,
  todayIn,
  WEDDING_YEARS_AHEAD,
} from "./dates";
import { EMAIL_HELP, isEmail } from "./email-address";
import { readMapLink } from "./map-links";
import { checkPhone } from "./phone";
import { AppError } from "./result";
import type { TimeZone } from "./time-zones";
import { hasVisibleText } from "./visible-text";

/** Required text: trimmed, not empty, and never longer than `max`. */
export const text = (max: number) =>
  z
    .string("Fill this in")
    .trim()
    .min(1, "Fill this in")
    .max(max, `Use ${max} characters or fewer`)
    .refine(hasVisibleText, "Fill this in");

/** Optional text: anything empty is stored as `null`. */
export const optionalText = (max: number) =>
  z
    .string("Enter text")
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .nullish()
    .transform((value) => (value && hasVisibleText(value) ? value : null));

/** One phone number, tidied. */
export const phoneNumber = text(40).transform((typed, context) => {
  const result = checkPhone(typed);
  if ("phone" in result) return result.phone;
  context.addIssue({ code: "custom", message: result.problem });
  return z.NEVER;
});

/** A family's email address, or `null` when it is left empty. */
export const optionalEmail = z
  .string(EMAIL_HELP)
  .trim()
  .toLowerCase()
  .max(254, "Use 254 characters or fewer")
  .nullish()
  .transform((value, context) => {
    if (!value) return null;
    if (isEmail(value)) return value;
    context.addIssue({ code: "custom", message: EMAIL_HELP });
    return z.NEVER;
  });

/** A whole number of paise, above 0. */
export const paise = z
  .int("Enter a valid amount")
  .positive("Enter an amount more than ₹0");

/** A day such as `2027-02-14`, kept as text. */
export const calendarDay = z
  .string("Enter a valid date")
  .refine(isCalendarDay, "Enter a valid date");

/**
 * A day from today, where the wedding is, up to a few years ahead. `savedDay` may stay as it is after it has
 * passed, so the other details can still be corrected.
 */
export const upcomingDay = (timeZone: TimeZone, savedDay: string | null = null) =>
  calendarDay
    .refine(
      (day) => day >= todayIn(timeZone) || day === savedDay,
      "Choose today or a later date",
    )
    .refine(
      (day) => day <= latestWeddingDay(todayIn(timeZone)),
      `Choose a date within the next ${WEDDING_YEARS_AHEAD} years`,
    );

/**
 * The day something was paid: today where the wedding is, or earlier. `savedDay` may stay,
 * because a new time zone can turn it into tomorrow.
 */
export const paymentDay = (timeZone: TimeZone, savedDay: string | null = null) =>
  calendarDay
    .refine(
      (day) => day <= todayIn(timeZone) || day === savedDay,
      "Choose today or an earlier date",
    )
    .refine(
      (day) => day >= earliestPaymentDay(todayIn(timeZone)) || day === savedDay,
      `Choose a date within the last ${PAYMENT_YEARS_BACK} years`,
    );

/** A time such as `17:30`, kept as text. */
export const clockTime = z
  .string("Enter a valid time")
  .refine(isClockTime, "Enter a valid time");

const MAP_LINK_HELP = "Paste a Google Maps link that starts with https://";

/** A link to a place on Google Maps, or `null` when it is left empty. */
export const optionalMapLink = optionalText(2000).transform((value, context) => {
  const link = value && readMapLink(value);
  if (value && !link) context.addIssue({ code: "custom", message: MAP_LINK_HELP });
  return link || null;
});

/** Indian time such as `2027-02-14T10:30`, turned into a UTC date. */
export const indianDateTime = z
  .string("Enter a valid date and time")
  .refine(isIndianDateTime, { error: "Enter a valid date and time", abort: true })
  .transform(indianDateTimeToUtc);

/** Checks input from outside. Throws `INVALID_INPUT` with one message per field. */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;

  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    if (issue.path.length > 0) fields[issue.path.join(".")] ??= issue.message;
  }
  throw new AppError("INVALID_INPUT", "Please check the details and try again.", fields);
}
