import "server-only";
import { type ClientSession, type Filter, ObjectId } from "mongodb";
import { z } from "zod";
import { withTransaction } from "@/lib/db/client";
import { objectId } from "@/lib/ids";
import { readJpegSize } from "@/lib/jpeg";
import { requirePermission } from "@/lib/permissions";
import { deleteFile, readFile, saveFile, UPLOAD_SECONDS, uploadLink } from "@/lib/r2";
import { countAttempt } from "@/lib/rate-limits";
import { AppError, logUnexpected } from "@/lib/result";
import { parseInput } from "@/lib/validation";
import { findUploadEvent, hasEvent } from "@/modules/events/events";
import {
  readCoupleNames,
  readStorage,
  reserveStorage,
  swapCouplePhoto,
} from "@/modules/weddings/weddings";
import { clearDeleted, clearUnfinished } from "./photos";
import {
  albumKeys,
  type PhotoRecord,
  photos,
  UPLOAD_ENDS_MS,
  uploadKeys,
} from "./records";
import {
  type CancelOutcome,
  MAX_FILES,
  MAX_PHOTO_BYTES,
  type UploadOutcome,
  type UploadPage,
  type UploadTicket,
} from "./types";

// An upload takes three steps. The browser asks for links here, sends the files straight
// to R2, then says that it is done. Until the files have been checked, nobody sees them.

/** Who is uploading. Guests have no account, only a random name for their device. */
export type Uploader = { userId: ObjectId | null; device: string | null };

const MAX_SIDE = 4096;
const MAX_THUMBNAIL_BYTES = 300 * 1024;
const PER_DEVICE = 100;
const PER_EVENT = 1000;
const DAY_IN_MINUTES = 24 * 60;

const fileInput = z.object({
  contentType: z.literal("image/jpeg", "Only photos can be added"),
  sizeBytes: z.int().min(1).max(MAX_PHOTO_BYTES, "This photo is too large"),
  thumbnailSizeBytes: z.int().min(1).max(MAX_THUMBNAIL_BYTES),
  width: z.int().min(1).max(MAX_SIDE),
  height: z.int().min(1).max(MAX_SIDE),
});
const files = z.array(fileInput).min(1).max(MAX_FILES);

const placeInput = z.union([
  z.object({ uploadToken: z.string() }),
  z.object({ weddingId: objectId, purpose: z.literal("couple") }),
  z.object({ weddingId: objectId, eventId: objectId }),
]);

type Place = Pick<PhotoRecord, "weddingId" | "eventId" | "source" | "uploadedBy">;

const deadCode = () =>
  new AppError(
    "LINK_EXPIRED",
    "This QR code no longer works. Please ask the family for the new one.",
  );

/** Finds where the photos go, and checks that this person may add them there. */
async function findPlace(input: unknown, { userId }: Uploader): Promise<Place> {
  const place = parseInput(placeInput, input);
  if ("uploadToken" in place) {
    const event = await findUploadEvent(place.uploadToken);
    if (!event) throw deadCode();
    const { weddingId, eventId } = event;
    return { weddingId, eventId, source: "qr", uploadedBy: null };
  }
  if (!userId) {
    throw new AppError("NOT_LOGGED_IN", "Your login has ended. Please log in again.");
  }
  const isCouple = "purpose" in place;
  const { weddingId } = await requirePermission(
    userId,
    place.weddingId,
    isCouple ? "website" : "photos",
  );
  const eventId = isCouple ? null : place.eventId;
  return { weddingId, eventId, source: "team", uploadedBy: userId };
}

/** Takes space for the photos, and gives a link for each file. */
export async function requestUploads(
  input: unknown,
  uploader: Uploader,
): Promise<{ uploads: UploadTicket[] }> {
  const place = await findPlace(input, uploader);
  const wanted = parseInput(z.object({ files }), input).files;
  if (!place.eventId && wanted.length > 1) {
    throw new AppError("INVALID_INPUT", "Choose one photo of the two of you.");
  }
  if (place.source === "qr") await countTries(place, uploader, wanted.length);

  await clearUnfinished(place.weddingId);
  const now = new Date();
  const records = wanted.map((file) => {
    const _id = new ObjectId();
    return {
      _id,
      ...place,
      device: place.source === "qr" ? uploader.device : null,
      ...uploadKeys(_id),
      sizeBytes: file.sizeBytes + file.thumbnailSizeBytes,
      thumbnailSizeBytes: file.thumbnailSizeBytes,
      width: file.width,
      height: file.height,
      status: "uploading" as const,
      approvedBy: null,
      createdAt: now,
      arrivedAt: null,
    };
  });
  const total = records.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0);
  try {
    await withTransaction(async (transaction) => {
      // This writes to the wedding, so an event can't be deleted at the same moment.
      await reserveStorage(place.weddingId, total, transaction);
      if (
        place.eventId &&
        !(await hasEvent(place.weddingId, place.eventId, transaction))
      ) {
        throw new AppError("NOT_FOUND", "We couldn’t find that event.");
      }
      if (place.source === "qr") {
        await refuseTooMany(place, uploader, wanted.length, transaction);
      }
      await photos().insertMany(records, { session: transaction });
    });
  } catch (error) {
    if (error instanceof AppError && error.code === "STORAGE_FULL") {
      throw new AppError(
        "STORAGE_FULL",
        place.source === "qr"
          ? "This album can’t take more photos right now. Please tell the family."
          : "Your storage is full. Delete some photos to add more.",
      );
    }
    throw error;
  }
  return {
    uploads: records.map(({ _id, key, thumbnailKey, sizeBytes, thumbnailSizeBytes }) => ({
      photoId: _id.toHexString(),
      photoUrl: uploadLink(key, sizeBytes - thumbnailSizeBytes),
      thumbnailUrl: uploadLink(thumbnailKey, thumbnailSizeBytes),
      expiresInSeconds: UPLOAD_SECONDS,
    })),
  };
}

/**
 * A guest's limits count the photos that arrived, and the ones on their way. One that broke
 * off doesn't count. By device and by event, because guests at a venue often share one
 * internet address. Call it after taking the space: that makes uploads to one wedding take
 * turns, so photos sent at the same moment can't pass a limit together.
 */
async function refuseTooMany(
  { weddingId, eventId }: Place,
  { device }: Uploader,
  amount: number,
  transaction: ClientSession,
): Promise<void> {
  const count = (more: Filter<PhotoRecord>) =>
    photos().countDocuments(
      {
        weddingId,
        source: "qr",
        status: { $in: ["uploading", "pending", "approved"] },
        createdAt: { $gt: new Date(Date.now() - DAY_IN_MINUTES * 60_000) },
        ...more,
      },
      { session: transaction },
    );
  if (device && (await count({ device })) + amount > PER_DEVICE) {
    throw new AppError(
      "TOO_MANY_REQUESTS",
      `You can add up to ${PER_DEVICE} photos in 24 hours. Thank you for sharing so many!`,
    );
  }
  if ((await count({ eventId })) + amount > PER_EVENT) {
    throw new AppError(
      "TOO_MANY_REQUESTS",
      "This album has had a lot of photos today. Please try again tomorrow.",
    );
  }
}

/** Much higher limits that also count failed tries, so nobody can send files without end. */
async function countTries(
  { eventId }: Place,
  { device }: Uploader,
  amount: number,
): Promise<void> {
  const limit = {
    amount,
    minutes: DAY_IN_MINUTES,
    message: "Too many photos were sent from here today.",
  };
  if (device) {
    await countAttempt(`qr-device:${device}`, { ...limit, max: PER_DEVICE * 10 });
  }
  await countAttempt(`qr-event:${eventId?.toHexString()}`, {
    ...limit,
    max: PER_EVENT * 10,
  });
}

const doneInput = z.object({ photoIds: z.array(objectId).min(1).max(MAX_FILES) });

/** Checks each file, and moves the good ones into the album. */
export async function completeUploads(
  input: unknown,
  uploader: Uploader,
): Promise<{ results: UploadOutcome[] }> {
  const place = await findPlace(input, uploader);
  const { photoIds } = parseInput(doneInput, input);
  const results = await Promise.all(
    photoIds.map(async (id): Promise<UploadOutcome> => {
      const photoId = id.toHexString();
      try {
        return { photoId, status: await complete(id, place) };
      } catch (error) {
        logUnexpected(error);
        return { photoId, status: "retry" };
      }
    }),
  );
  await clearDeleted(place.weddingId);
  return { results };
}

async function complete(
  _id: ObjectId,
  { weddingId, eventId, source, uploadedBy }: Place,
): Promise<UploadOutcome["status"]> {
  const mine = { _id, weddingId, eventId, source, uploadedBy };
  const record = await photos().findOne(mine);
  if (!record || record.status === "deleting") return "refused";
  if (record.status !== "uploading") return "saved"; // the first answer got lost
  const isLate = record.createdAt.getTime() < Date.now() - UPLOAD_ENDS_MS;

  const [photo, thumbnail] = isLate
    ? [null, null]
    : await Promise.all([
        readFile(record.key, MAX_PHOTO_BYTES),
        readFile(record.thumbnailKey, MAX_THUMBNAIL_BYTES),
      ]);
  const size = photo && readJpegSize(photo);
  const smallSize = thumbnail && readJpegSize(thumbnail);
  const isGood =
    size &&
    smallSize &&
    photo.length === record.sizeBytes - record.thumbnailSizeBytes &&
    thumbnail.length === record.thumbnailSizeBytes &&
    [size.width, size.height, smallSize.width, smallSize.height].every(
      (side) => side <= MAX_SIDE,
    );
  if (!isGood) {
    const { matchedCount } = await photos().updateOne(
      { _id, status: "uploading" },
      { $set: { status: "deleting" } },
    );
    // The same request may have arrived twice, and the other one moved the files.
    return matchedCount === 0 && (await isInAlbum(_id)) ? "saved" : "refused";
  }

  // Saved again at an address that no upload link reaches, so the checked files are the
  // ones that people see.
  const { key, thumbnailKey } = albumKeys(weddingId, _id);
  const moveToAlbum = async (transaction: ClientSession) => {
    const { matchedCount } = await photos().updateOne(
      { _id, status: "uploading" },
      {
        $set: {
          key,
          thumbnailKey,
          ...size,
          status: source === "qr" ? "pending" : "approved",
          arrivedAt: new Date(),
        },
      },
      { session: transaction },
    );
    if (matchedCount === 0) return false;
    if (eventId) return true;
    const oldKey = await swapCouplePhoto(weddingId, key, transaction);
    if (oldKey) {
      await photos().updateOne(
        { weddingId, eventId: null, key: oldKey },
        { $set: { status: "deleting" } },
        { session: transaction },
      );
    }
    return true;
  };

  // Both saves have to end before anything can be cleaned up.
  const saves = await Promise.allSettled([
    saveFile(key, photo),
    saveFile(thumbnailKey, thumbnail),
  ]);
  let isSaved = false;
  try {
    const failed = saves.find((save) => save.status === "rejected");
    if (failed) throw failed.reason;
    isSaved = await withTransaction(moveToAlbum);
  } catch (error) {
    logUnexpected(error);
  }
  if (!isSaved) {
    // The same request may have arrived twice, or only the database's answer got lost.
    const now = await photos().findOne({ _id });
    if (now?.status === "pending" || now?.status === "approved") return "saved";
    // While the record is there, whatever ends this upload also deletes these files.
    if (now?.status === "uploading") return "retry";
    await Promise.all([deleteFile(key), deleteFile(thumbnailKey)]);
    return "refused";
  }
  await Promise.all([deleteFile(record.key), deleteFile(record.thumbnailKey)]).catch(
    logUnexpected,
  );
  return "saved";
}

/** Ends uploads that broke off, so they give back their space and the guest's count. */
export async function cancelUploads(
  input: unknown,
  uploader: Uploader,
): Promise<{ results: CancelOutcome[] }> {
  const place = await findPlace(input, uploader);
  const { photoIds } = parseInput(doneInput, input);
  const results = await Promise.all(
    photoIds.map(async (_id): Promise<CancelOutcome> => {
      const mine = { ...place, _id };
      await photos().updateOne(
        { ...mine, status: "uploading" },
        { $set: { status: "deleting" } },
      );
      const isSaved = (await photos().countDocuments({ ...mine, status: SAVED })) > 0;
      return { photoId: _id.toHexString(), status: isSaved ? "saved" : "cancelled" };
    }),
  );
  await clearDeleted(place.weddingId);
  return { results };
}

const SAVED = { $in: ["pending", "approved"] } satisfies Filter<PhotoRecord>["status"];

const isInAlbum = async (_id: ObjectId) =>
  (await photos().countDocuments({ _id, status: SAVED })) > 0;

/** What a QR code opens, or `null` when it was replaced or never existed. */
export async function getUploadPage(token: unknown): Promise<UploadPage | null> {
  const event = await findUploadEvent(token);
  if (!event) return null;
  // Less than one ordinary photo would fit.
  const isFull = async () => {
    const { usedBytes, limitBytes } = await readStorage(event.weddingId);
    return limitBytes - usedBytes < 500_000;
  };
  const names = await readCoupleNames(event.weddingId);
  let isAlbumFull = await isFull();
  if (isAlbumFull) {
    // Uploads that broke off may hold the space, and guests can't add a photo to end them.
    await clearUnfinished(event.weddingId);
    isAlbumFull = await isFull();
  }
  return {
    ...names,
    eventName: event.name,
    isFull: isAlbumFull,
  };
}
