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
};

/** A message for each answer that looks empty, or `null`. The server checks the rest. */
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
