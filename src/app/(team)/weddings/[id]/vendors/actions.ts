"use server";

import { objectId } from "@/lib/ids";
import type { Result } from "@/lib/result";
import { parseInput } from "@/lib/validation";
import {
  createVendor,
  deleteVendor,
  getVendor,
  updateVendor,
} from "@/modules/vendors/vendors";
import type { Vendor } from "@/modules/vendors/types";
import { asUser, change } from "../action-parts";

export async function createVendorAction(
  weddingId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(weddingId, async (userId, wedding) => {
    await createVendor(userId, wedding, input);
  });
}

export async function updateVendorAction(
  weddingId: unknown,
  vendorId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) =>
    updateVendor(userId, wedding, parseInput(objectId, vendorId), input),
  );
}

export async function deleteVendorAction(
  weddingId: unknown,
  vendorId: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) =>
    deleteVendor(userId, wedding, parseInput(objectId, vendorId)),
  );
}

/** What is saved now, for an edit form that someone else's change has overtaken. */
export async function getLatestVendorAction(
  weddingId: unknown,
  vendorId: unknown,
): Promise<Result<Vendor>> {
  return asUser(weddingId, (userId, wedding) =>
    getVendor(userId, wedding, parseInput(objectId, vendorId)),
  );
}
