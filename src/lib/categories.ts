import { nameKey } from "./name-key";

/** The ready-made categories that expenses and vendors share, in the order shown. */
export const READY_CATEGORIES = [
  "Venue",
  "Food",
  "Decoration",
  "Clothes",
  "Jewellery",
  "Photography",
  "Mehndi and makeup",
  "Music",
  "Travel and stay",
  "Invitations",
  "Gifts",
  "Priest and pooja",
  "Other",
];

export const CATEGORY_LENGTH = 40;

/** What a category field offers. `usedOnce` are the wedding's own that one record uses. */
export type CategoryChoices = { categories: string[]; usedOnce: string[] };

/** `used` has the category of every record, so also the repeated ones. */
export function toCategoryChoices(used: string[]): CategoryChoices {
  const keys = used.map(nameKey);
  const ready = new Set(READY_CATEGORIES.map(nameKey));
  const usedOnce = used.filter((category) => {
    const key = nameKey(category);
    return !ready.has(key) && keys.indexOf(key) === keys.lastIndexOf(key);
  });
  return { categories: listCategories(used), usedOnce };
}

/**
 * The categories whose spelling a record has to follow. One that only this record uses
 * isn't among them, so its capitals can be corrected.
 */
export const spelledByOthers = (
  { categories, usedOnce }: CategoryChoices,
  own?: string,
): string[] =>
  own && usedOnce.includes(own)
    ? categories.filter((category) => category !== own)
    : categories;

/** The ready-made categories, then the wedding's own by name. Each spelling once. */
export function listCategories(used: string[]): string[] {
  const own = new Map<string, string>();
  const ready = new Set(READY_CATEGORIES.map(nameKey));
  for (const category of used) {
    const key = nameKey(category);
    if (!ready.has(key) && !own.has(key)) own.set(key, category);
  }
  return [...READY_CATEGORIES, ...[...own.values()].sort((a, b) => a.localeCompare(b))];
}

/**
 * The spelling to save: the one a category already has, so "venue" becomes "Venue". A new
 * one starts with a capital letter, like the ready-made ones.
 */
export function spellCategory(typed: string, categories: string[]): string {
  const clean = typed.trim().replace(/\s+/g, " ");
  const known = categories.find((category) => nameKey(category) === nameKey(clean));
  if (known) return known;
  const [first = "", ...rest] = clean;
  return first.toUpperCase() + rest.join("");
}
