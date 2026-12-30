import type { WeddingDetails } from "@/modules/weddings/weddings";
import { DETAIL_NAMES, type DetailName } from "./details";

export type Merge = {
  typed: WeddingDetails;
  latest: WeddingDetails;
  /** The person's own changes, on top of the latest details. */
  details: WeddingDetails;
  /** What someone else changed. It `clashes` if this person entered something else there. */
  changes: { name: DetailName; clashes: boolean }[];
};

/**
 * Brings a form up to date after someone else saved. `opened` is what the form started
 * with. A field this person didn't touch takes the latest value; the rest stay as typed.
 */
export function mergeDetails(
  opened: WeddingDetails,
  typed: WeddingDetails,
  latest: WeddingDetails,
): Merge {
  const touched = DETAIL_NAMES.filter((name) => typed[name] !== opened[name]);
  const own = Object.fromEntries(touched.map((name) => [name, typed[name]]));
  const details: WeddingDetails = { ...latest, ...own };
  return {
    typed,
    latest,
    // A time means nothing without a day.
    details: details.weddingDate === null ? { ...details, startTime: null } : details,
    changes: DETAIL_NAMES.filter((name) => latest[name] !== opened[name]).map((name) => ({
      name,
      clashes: touched.includes(name) && typed[name] !== latest[name],
    })),
  };
}
