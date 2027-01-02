"use server";

import { refresh } from "next/cache";
import { type Result, toResult } from "@/lib/result";
import {
  getFamilyPhotoDownload,
  getFamilyPhotos,
  submitRsvp,
} from "@/modules/invitations/family";
import type { PhotoList } from "@/modules/photos/types";

/** For people without an account. The token from the page's address is their only key. */
export async function submitRsvpAction(
  token: unknown,
  input: unknown,
): Promise<Result<void>> {
  const result = await toResult(() => submitRsvp(token, input));
  // Also after a refusal: the event may have moved, or the link may have been replaced.
  refresh();
  return result;
}

export async function getFamilyPhotosAction(
  token: unknown,
  input: unknown,
): Promise<Result<PhotoList>> {
  return toResult(() => getFamilyPhotos(token, input));
}

export async function getFamilyPhotoDownloadAction(
  token: unknown,
  photoId: unknown,
): Promise<Result<string>> {
  return toResult(() => getFamilyPhotoDownload(token, photoId));
}
