import { hasVisibleText } from "@/lib/visible-text";
import type { FirstDetails } from "@/modules/weddings/weddings";
import type { Mistakes } from "./new/step-fields";

/** The couple, date and city from a form. An undecided date is `null`. */
export function readDetails(form: HTMLFormElement): FirstDetails {
  return {
    brideName: readField(form, "brideName"),
    groomName: readField(form, "groomName"),
    weddingDate: new FormData(form).has("undecided")
      ? null
      : readField(form, "weddingDate"),
    city: readField(form, "city"),
  };
}

export const readField = (form: HTMLFormElement, name: string) =>
  String(new FormData(form).get(name) ?? "").trim();

const EMPTY_MESSAGES: Record<string, string> = {
  creatorIs: "Choose one to continue",
  weddingDate: "Choose a date, or tick the box below",
  day: "Choose a date",
};

/**
 * A message for each date or time that is only partly filled in, like 6:30 without AM or
 * PM. Browsers send those as empty, so without this they would be lost silently.
 */
export function findUnfinished(form: HTMLFormElement): Mistakes | null {
  const unfinished = [...form.querySelectorAll("input")].filter(
    (input) => !input.disabled && input.validity.badInput,
  );
  if (unfinished.length === 0) return null;
  return Object.fromEntries(
    unfinished.map(({ name, type }) => [
      name,
      `Finish the ${type === "date" ? "date" : "time"}, or clear it`,
    ]),
  );
}

/** What to fix before sending a form, or `null`. The server checks the rest. */
export function findMistakes<Name extends string>(
  form: HTMLFormElement,
  answers: Record<Name, string | null>,
  required: readonly Name[],
): Mistakes | null {
  const empty = findEmpty(answers, required);
  const unfinished = findUnfinished(form);
  return empty || unfinished ? { ...empty, ...unfinished } : null;
}

/** A message for each answer that looks empty, or `null`. */
export function findEmpty<Name extends string>(
  answers: Record<Name, string | null>,
  names: readonly Name[],
): Mistakes | null {
  const empty = names.filter((name) => {
    const answer = answers[name];
    return typeof answer === "string" && !hasVisibleText(answer);
  });
  if (empty.length === 0) return null;
  return Object.fromEntries(
    empty.map((name) => [name, EMPTY_MESSAGES[name] ?? "Fill this in"]),
  );
}
