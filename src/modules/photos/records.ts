import "server-only";
import type { ClientSession, ObjectId } from "mongodb";
import { getCollection } from "@/lib/db/client";
import { AppError } from "@/lib/result";

export type PhotoRecord = {
  weddingId: ObjectId;
  /** The album. The couple photo has none. */
  eventId: ObjectId | null;
  key: string;
  thumbnailKey: string;
  /** Both files together. */
  sizeBytes: number;
  thumbnailSizeBytes: number;
  width: number;
  height: number;
  /**
   * `uploading` has its space but no checked file yet. `deleting` is gone for everyone,
   * and only remembers the files until they are deleted too.
   */
  status: "uploading" | "pending" | "approved" | "deleting";
  source: "team" | "qr";
  /** A random name for a guest's phone, which only counts its photos. */
  device: string | null;
  uploadedBy: ObjectId | null;
  approvedBy: ObjectId | null;
  createdAt: Date;
  /** When its upload was finished. */
  arrivedAt: Date | null;
};

/** Where the browser sends the two files. */
export const uploadKeys = (photoId: ObjectId) => {
  const name = `uploads/${photoId.toHexString()}`;
  return { key: `${name}.jpg`, thumbnailKey: `${name}-small.jpg` };
};

/** Where they are after they have been checked. No upload link reaches these. */
export const albumKeys = (weddingId: ObjectId, photoId: ObjectId) => {
  const name = `weddings/${weddingId.toHexString()}/${photoId.toHexString()}`;
  return { key: `${name}.jpg`, thumbnailKey: `${name}-small.jpg` };
};

/** An upload that isn't finished by then gives its space back. Its links end sooner. */
export const UPLOAD_ENDS_MS = 20 * 60_000;

export const photos = () => getCollection<PhotoRecord>("photos");

/**
 * For the events module, in the transaction that deletes an event. Photos can't be brought
 * back, so the team has to delete them first. Uploads that aren't finished end here, since
 * most of them have broken off. This is apart from the other functions, because those read
 * events.
 */
export async function closeAlbum(
  weddingId: ObjectId,
  eventId: ObjectId,
  transaction: ClientSession,
): Promise<void> {
  const count = await photos().countDocuments(
    { weddingId, eventId, status: { $in: ["pending", "approved"] } },
    { session: transaction },
  );
  if (count > 0) {
    throw new AppError(
      "CONFLICT",
      `This event still has ${count === 1 ? "1 photo" : `${count} photos`}. Delete ${count === 1 ? "it" : "them"} on the Photos page first, so nothing is lost by accident.`,
    );
  }
  await photos().updateMany(
    { weddingId, eventId, status: "uploading" },
    { $set: { status: "deleting" } },
    { session: transaction },
  );
}
