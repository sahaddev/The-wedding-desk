import type { WeddingDetails } from "@/modules/weddings/weddings";
import { type Merge, mergeEdits } from "../../merge";
import { DETAIL_NAMES } from "./details";

/** Merges the wedding's details after someone else saved while this person was typing. */
export function mergeDetails(
  opened: WeddingDetails,
  typed: WeddingDetails,
  latest: WeddingDetails,
): Merge<WeddingDetails> {
  const merge = mergeEdits(DETAIL_NAMES, opened, typed, latest);
  // A time means nothing without a day.
  const { details } = merge;
  return details.weddingDate === null
    ? { ...merge, details: { ...details, startTime: null } }
    : merge;
}
