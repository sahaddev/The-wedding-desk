import "server-only";
import type { ObjectId } from "mongodb";
import { z } from "zod";
import { withTransaction } from "@/lib/db/client";
import { objectId } from "@/lib/ids";
import { requirePermission } from "@/lib/permissions";
import { logUnexpected } from "@/lib/result";
import { deleteFile } from "@/lib/r2";
import { parseInput } from "@/lib/validation";
import { getEvent, getEvents, getUploadLinks } from "@/modules/events/events";
import {
  readStorage,
  releaseStorage,
  swapCouplePhoto,
} from "@/modules/weddings/weddings";
import { countPhotos, readAlbumPage, readDownload } from "./albums";
import {
  albumKeys,
  uploadKeys,
  type PhotoRecord,
  photos,
  UPLOAD_ENDS_MS,
} from "./records";
import {
  type Album,
  type AlbumPart,
  type PhotoList,
  type Storage,
  TEAM_PAGE,
} from "./types";

/** Every event's album, how much space is used, and what waits for the team. */
export async function getAlbums(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<{ albums: Album[]; storage: Storage }> {
  const access = await requirePermission(userId, weddingId, "photos");
  await clearUnfinished(access.weddingId); // so the storage shown is right
  const [events, links, counts, storage] = await Promise.all([
    getEvents(userId, access.weddingId),
    getUploadLinks(userId, access.weddingId),
    countPhotos(access.weddingId),
    readStorage(access.weddingId),
  ]);
  const albums = await Promise.all(
    events.map(async ({ id, name, day }) => {
      const mine = counts.filter(({ eventId }) => eventId.equals(id));
      const count = (part: AlbumPart) =>
        mine.find(({ status }) => status === part)?.count ?? 0;
      const newest = mine.some(({ status }) => status === "approved")
        ? await readAlbumPage(access.weddingId, mine[0]!.eventId, "approved", { take: 1 })
        : null;
      return {
        eventId: id,
        name,
        day,
        count: count("approved"),
        waiting: count("pending"),
        cover: newest?.photos[0] ?? null,
        qrLink: links.get(id) ?? "",
      };
    }),
  );
  return { albums, storage };
}

/** One event's album for the team: the first photos of one part, and both counts. */
export async function getAlbum(
  userId: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,
  part: AlbumPart,
): Promise<{
  name: string;
  qrLink: string;
  count: number;
  waiting: number;
  first: PhotoList;
  storage: Storage;
}> {
  const access = await requirePermission(userId, weddingId, "photos");
  const { name } = await getEvent(userId, access.weddingId, eventId);
  await clearUnfinished(access.weddingId);
  const other = part === "approved" ? "pending" : "approved";
  const [links, first, otherTotal, storage] = await Promise.all([
    getUploadLinks(userId, access.weddingId),
    readAlbumPage(access.weddingId, eventId, part, { take: TEAM_PAGE }),
    photos().countDocuments({ weddingId: access.weddingId, eventId, status: other }),
    readStorage(access.weddingId),
  ]);
  return {
    name,
    qrLink: links.get(eventId.toHexString()) ?? "",
    count: part === "approved" ? first.total : otherTotal,
    waiting: part === "pending" ? first.total : otherTotal,
    first,
    storage,
  };
}

const albumPage = z.object({
  eventId: objectId,
  part: z.enum(["approved", "pending"]),
  after: objectId.nullable(),
  take: z.int().min(1).max(500),
});

export async function getAlbumPhotos(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<PhotoList> {
  const access = await requirePermission(userId, weddingId, "photos");
  const { eventId, part, after, take } = parseInput(albumPage, input);
  return readAlbumPage(access.weddingId, eventId, part, { after, take });
}

export async function getPhotoDownload(
  userId: ObjectId,
  weddingId: ObjectId,
  photoId: unknown,
): Promise<string> {
  const access = await requirePermission(userId, weddingId, "photos");
  return readDownload(access.weddingId, parseInput(objectId, photoId), {
    status: { $in: ["approved", "pending"] },
  });
}

const chosenPhotos = z.object({ photoIds: z.array(objectId).min(1).max(500) });

/** Shows guests' photos to the families invited to that event. */
export async function approvePhotos(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<{ count: number }> {
  const access = await requirePermission(userId, weddingId, "photos");
  const { photoIds } = parseInput(chosenPhotos, input);
  const { modifiedCount } = await photos().updateMany(
    { _id: { $in: photoIds }, weddingId: access.weddingId, status: "pending" },
    { $set: { status: "approved", approvedBy: access.userId } },
  );
  return { count: modifiedCount };
}

const everyPhoto = z.object({ eventId: objectId, seenAt: z.iso.datetime() });

/** The same for an album's whole list, without photos that came after the page was opened. */
export async function approveAllPhotos(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<{ count: number }> {
  const access = await requirePermission(userId, weddingId, "photos");
  const { eventId, seenAt } = parseInput(everyPhoto, input);
  const { modifiedCount } = await photos().updateMany(
    {
      weddingId: access.weddingId,
      eventId,
      status: "pending",
      arrivedAt: { $lte: new Date(seenAt) },
    },
    { $set: { status: "approved", approvedBy: access.userId } },
  );
  return { count: modifiedCount };
}

/** Rejects or deletes photos. Nobody can see them from this moment. */
export async function deletePhotos(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<{ count: number }> {
  const access = await requirePermission(userId, weddingId, "photos");
  const { photoIds } = parseInput(chosenPhotos, input);
  const { modifiedCount } = await photos().updateMany(
    {
      _id: { $in: photoIds },
      weddingId: access.weddingId,
      eventId: { $ne: null }, // the couple photo has its own way
      status: { $in: ["pending", "approved"] },
    },
    { $set: { status: "deleting" } },
  );
  await clearDeleted(access.weddingId, photoIds.length);
  return { count: modifiedCount };
}

export async function removeCouplePhoto(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "website");
  await withTransaction(async (transaction) => {
    const key = await swapCouplePhoto(access.weddingId, null, transaction);
    if (!key) return;
    await photos().updateOne(
      { weddingId: access.weddingId, eventId: null, key },
      { $set: { status: "deleting" } },
      { session: transaction },
    );
  });
  await clearDeleted(access.weddingId);
}

/**
 * Deletes the files of photos that are gone, and then gives their space back. The record
 * goes last. If R2 doesn't answer, it stays, and the next upload or deletion tries again.
 */
export async function clearDeleted(weddingId: ObjectId, max = 20): Promise<void> {
  const gone = await photos()
    .find({ weddingId, status: "deleting" })
    .limit(Math.max(max, 20))
    .toArray();
  const AT_ONCE = 10;
  try {
    for (let start = 0; start < gone.length; start += AT_ONCE) {
      await Promise.all(gone.slice(start, start + AT_ONCE).map(clearOne));
    }
  } catch (error) {
    logUnexpected(error);
  }
}

async function clearOne(record: PhotoRecord & { _id: ObjectId }): Promise<void> {
  // An upload can break off while its files are saved again, so both places are emptied.
  const places = [uploadKeys(record._id), albumKeys(record.weddingId, record._id)];
  await Promise.all(
    places.flatMap(({ key, thumbnailKey }) => [
      deleteFile(key),
      deleteFile(thumbnailKey),
    ]),
  );
  await withTransaction(async (transaction) => {
    const { deletedCount } = await photos().deleteOne(
      { _id: record._id, status: "deleting" },
      { session: transaction },
    );
    // Someone else may have just cleared it, and the space must come back only once.
    if (deletedCount > 0) {
      await releaseStorage(record.weddingId, record.sizeBytes, transaction);
    }
  });
}

/** Ends uploads that were never finished. */
export async function clearUnfinished(weddingId: ObjectId): Promise<void> {
  await photos().updateMany(
    {
      weddingId,
      status: "uploading",
      createdAt: { $lt: new Date(Date.now() - UPLOAD_ENDS_MS) },
    },
    { $set: { status: "deleting" } },
  );
  await clearDeleted(weddingId);
}
