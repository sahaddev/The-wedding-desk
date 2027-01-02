"use server";

import type { Result } from "@/lib/result";
import { removeCouplePhoto } from "@/modules/photos/photos";
import {
  getWebsiteSettings,
  isAddressFree,
  publishWebsite,
  unpublishWebsite,
  updateWebsite,
} from "@/modules/weddings/website";
import type { WebsiteSettings } from "@/modules/weddings/website-types";
import { asUser, change } from "../action-parts";

export async function updateWebsiteAction(
  weddingId: unknown,
  input: unknown,
): Promise<Result<WebsiteSettings>> {
  return change(weddingId, (userId, wedding) => updateWebsite(userId, wedding, input));
}

/** What is saved now, for a form that someone else's change has overtaken. */
export async function getLatestWebsiteAction(
  weddingId: unknown,
): Promise<Result<WebsiteSettings>> {
  return asUser(weddingId, getWebsiteSettings);
}

export async function isAddressFreeAction(
  weddingId: unknown,
  slug: unknown,
): Promise<Result<boolean>> {
  return asUser(weddingId, (userId, wedding) => isAddressFree(userId, wedding, slug));
}

export async function publishWebsiteAction(
  weddingId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) => publishWebsite(userId, wedding, input));
}

export async function unpublishWebsiteAction(weddingId: unknown): Promise<Result<void>> {
  return change(weddingId, unpublishWebsite);
}

export async function removeCouplePhotoAction(weddingId: unknown): Promise<Result<void>> {
  return change(weddingId, removeCouplePhoto);
}
