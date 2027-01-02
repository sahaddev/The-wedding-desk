import "server-only";
import type { ObjectId } from "mongodb";
import { getCollection } from "@/lib/db/client";
import type { VendorDetails } from "./types";

export type VendorRecord = VendorDetails & {
  weddingId: ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const vendors = () => getCollection<VendorRecord>("vendors");

/** The category of each of this wedding's vendors, except one. For expenses too. */
export async function listVendorCategories(
  weddingId: ObjectId,
  except?: ObjectId,
): Promise<string[]> {
  const records = await vendors()
    .find(except ? { weddingId, _id: { $ne: except } } : { weddingId }, {
      projection: { category: 1 },
    })
    .toArray();
  return records.map(({ category }) => category);
}
