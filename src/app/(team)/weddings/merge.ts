export type Merge<Details> = {
  typed: Details;
  latest: Details;
  /** The person's own changes, on top of the latest details. */
  details: Details;
  /** What someone else changed. It `clashes` if this person entered something else there. */
  changes: { name: keyof Details; clashes: boolean }[];
};

/**
 * Brings a form up to date after someone else saved. `opened` is what the form started
 * with. A field this person didn't touch takes the latest value; the rest stay as typed.
 */
export function mergeEdits<Details extends object>(
  names: readonly (keyof Details)[],
  opened: Details,
  typed: Details,
  latest: Details,
): Merge<Details> {
  const touched = names.filter((name) => typed[name] !== opened[name]);
  const own = Object.fromEntries(touched.map((name) => [name, typed[name]]));
  return {
    typed,
    latest,
    details: { ...latest, ...own },
    changes: names
      .filter((name) => latest[name] !== opened[name])
      .map((name) => ({
        name,
        clashes: touched.includes(name) && typed[name] !== latest[name],
      })),
  };
}
