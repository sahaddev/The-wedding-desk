import "server-only";
import { z } from "zod";
import { indianDateTimeToUtc, isCalendarDay, isIndianDateTime } from "./dates";
import { AppError } from "./result";

// Anything other than spaces, control characters and characters that show nothing, such
// as a zero-width space. The blank Braille pattern also looks empty.
const VISIBLE = /[^\s\p{Z}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/u;

/**
 * `trim()` leaves invisible characters in, so it can't tell when text looks empty.
 * They aren't removed, because Indian scripts and emoji use some of them inside words.
 */
export const hasVisibleText = (value: string) => VISIBLE.test(value);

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

/** A whole number of paise, above 0. */
export const paise = z.int("Enter a valid amount").positive("Enter an amount above ₹0");

/** A day such as `2027-02-14`, kept as text. */
export const calendarDay = z
  .string("Enter a valid date")
  .refine(isCalendarDay, "Enter a valid date");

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
