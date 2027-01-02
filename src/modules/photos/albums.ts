import "server-only";
import type { Filter, ObjectId } from "mongodb";
import { downloadLink, viewLink } from "@/lib/r2";
import { AppError } from "@/lib/result";
import { type PhotoRecord, photos } from "./records";
import {
  type AlbumPart,
  FAMILY_PAGE,
  type FamilyAlbum,
  type Photo,
  type PhotoList,
} from "./types";

// Reading albums, for the team's pages and for families. Whoever calls these checks
// permission or the family's link first.

const SHOWN = { key: 1, thumbnailKey: 1, width: 1, height: 1 } as const;

type Shown = Pick<PhotoRecord, keyof typeof SHOWN> & { _id: ObjectId };

export const toPhoto = ({ _id, key, thumbnailKey, width, height }: Shown): Photo => ({
  id: _id.toHexString(),
  url: viewLink(key),
  thumbnailUrl: viewLink(thumbnailKey),
  width,
  height,
});

/** Newest first. `after` is the last photo that the page already has. */
export async function readAlbumPage(
  weddingId: ObjectId,
  eventId: ObjectId,
  part: AlbumPart,
  { after = null, take }: { after?: ObjectId | null; take: number },
): Promise<PhotoList> {
  const album = { weddingId, eventId, status: part };
  const [records, total] = await Promise.all([
    photos()
      .find({ ...album, ...(after && { _id: { $lt: after } }) }, { projection: SHOWN })
      .sort({ _id: -1 })
      .limit(take)
      .toArray(),
    photos().countDocuments(album),
  ]);
  return { photos: records.map(toPhoto), total };
}

/** One album for each of these events that has approved photos. */
export async function readFamilyAlbums(
  weddingId: ObjectId,
  events: { id: string; name: string }[],
): Promise<FamilyAlbum[]> {
  const counted = await countPhotos(weddingId);
  const withPhotos = counted.filter(({ status }) => status === "approved");
  const albums = await Promise.all(
    events.map(async ({ id, name }) => {
      const eventId = withPhotos.find((one) => one.eventId.equals(id))?.eventId;
      if (!eventId) return [];
      const page = await readAlbumPage(weddingId, eventId, "approved", {
        take: FAMILY_PAGE,
      });
      return page.photos.length > 0 ? [{ eventId: id, name, ...page }] : [];
    }),
  );
  return albums.flat();
}

/** How many photos each event has, approved and waiting. */
export async function countPhotos(
  weddingId: ObjectId,
): Promise<{ eventId: ObjectId; status: AlbumPart; count: number }[]> {
  const groups = await photos()
    .aggregate<{
      _id: { eventId: ObjectId; status: AlbumPart };
      count: number;
    }>([
      {
        $match: {
          weddingId,
          eventId: { $ne: null },
          status: { $in: ["approved", "pending"] },
        },
      },
      { $group: { _id: { eventId: "$eventId", status: "$status" }, count: { $sum: 1 } } },
    ])
    .toArray();
  return groups.map(({ _id, count }) => ({ ..._id, count }));
}

export async function readDownload(
  weddingId: ObjectId,
  photoId: ObjectId,
  allowed: Filter<PhotoRecord>,
): Promise<string> {
  const record = await photos().findOne(
    { ...allowed, _id: photoId, weddingId },
    { projection: { key: 1 } },
  );
  if (!record) {
    throw new AppError("NOT_FOUND", "This photo isn’t in the album any more.");
  }
  return downloadLink(record.key, `wedding-photo-${photoId.toHexString().slice(-8)}.jpg`);
}
