"use server";

import { objectId } from "@/lib/ids";
import type { Result } from "@/lib/result";
import { parseInput } from "@/lib/validation";
import { replaceEventQr } from "@/modules/events/events";
import {
  approveAllPhotos,
  approvePhotos,
  deletePhotos,
  getAlbumPhotos,
  getPhotoDownload,
} from "@/modules/photos/photos";
import type { PhotoList } from "@/modules/photos/types";
import { asUser, change } from "../action-parts";

type Changed = Promise<Result<{ count: number }>>;

export async function approvePhotosAction(weddingId: unknown, input: unknown): Changed {
  return change(weddingId, (userId, wedding) => approvePhotos(userId, wedding, input));
}

export async function approveAllPhotosAction(
  weddingId: unknown,
  input: unknown,
): Changed {
  return change(weddingId, (userId, wedding) => approveAllPhotos(userId, wedding, input));
}

export async function deletePhotosAction(weddingId: unknown, input: unknown): Changed {
  return change(weddingId, (userId, wedding) => deletePhotos(userId, wedding, input));
}

export async function getAlbumPhotosAction(
  weddingId: unknown,
  input: unknown,
): Promise<Result<PhotoList>> {
  return asUser(weddingId, (userId, wedding) => getAlbumPhotos(userId, wedding, input));
}

export async function getPhotoDownloadAction(
  weddingId: unknown,
  photoId: unknown,
): Promise<Result<string>> {
  return asUser(weddingId, (userId, wedding) =>
    getPhotoDownload(userId, wedding, photoId),
  );
}

export async function replaceEventQrAction(
  weddingId: unknown,
  eventId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) =>
    replaceEventQr(userId, wedding, parseInput(objectId, eventId), input),
  );
}
