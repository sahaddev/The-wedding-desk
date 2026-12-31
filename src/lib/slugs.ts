export const SLUG_MAX = 70;

/** What someone typed, as an address: `Tanya Vikram` becomes `tanya-vikram`. */
export const tidySlug = (typed: string) =>
  typed.trim().toLowerCase().replace(/\s+/g, "-");

/** What is wrong with a website address, or `null` when it can be used. */
export function findSlugProblem(slug: string): string | null {
  if (slug === "") return "Fill this in";
  if (!/^[a-z0-9-]+$/.test(slug)) return "Use only English letters, numbers and hyphens";
  if (/^-|-$|--/.test(slug)) return "Put hyphens only between words";
  if (slug.length < 3) return "Use at least 3 characters";
  if (slug.length > SLUG_MAX) return `Use ${SLUG_MAX} characters or fewer`;
  return null;
}
