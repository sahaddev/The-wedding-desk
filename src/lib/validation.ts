import "server-only";
import { z } from "zod";
import { indianDateTimeToUtc, isCalendarDay, isIndianDateTime } from "./dates";
import { AppError } from "./result";

/** Required text: trimmed, not empty, and never longer than `max`. */
export const text = (max: number) =>
  z
    .string("Fill this in")
    .trim()
    .min(1, "Fill this in")
    .max(max, `Use ${max} characters or fewer`);

/** Optional text: anything empty is stored as `null`. */
export const optionalText = (max: number) =>
  z
    .string("Enter text")
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .nullish()
    .transform((value) => value || null);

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
