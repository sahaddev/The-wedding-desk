export const MAX_PHOTO_BYTES = 2 * 1024 ** 2;
/** Photos in one request. */
export const MAX_FILES = 10;
/** Photos that a page of the team's album, or of a family's gallery, adds at a time. */
export const TEAM_PAGE = 50;
export const FAMILY_PAGE = 12;

/** A photo as pages show it. Both links end after about an hour. */
export type Photo = {
  id: string;
  url: string;
  thumbnailUrl: string;
  width: number;
  height: number;
};

export type PhotoList = { photos: Photo[]; total: number };

export type Storage = { usedBytes: number; limitBytes: number };

/** One event's album, as the team's Photos page lists it. */
export type Album = {
  eventId: string;
  name: string;
  day: string | null;
  /** Photos that invited families can see. */
  count: number;
  waiting: number;
  cover: Photo | null;
  /** What the QR code opens. */
  qrLink: string;
};

/** Which part of an album: what families see, or what guests sent and nobody checked. */
export type AlbumPart = "approved" | "pending";

/** An album on a family's page, with its first photos. */
export type FamilyAlbum = PhotoList & { eventId: string; name: string };

/** What the page behind a QR code shows, and nothing more. */
export type UploadPage = {
  brideName: string;
  groomName: string;
  eventName: string;
  isFull: boolean;
};

/** A way in for one photo: two links that each take one file. */
export type UploadTicket = {
  photoId: string;
  photoUrl: string;
  thumbnailUrl: string;
  expiresInSeconds: number;
};

/** "retry" means that the storage didn't answer, and asking again may work. */
export type UploadOutcome = { photoId: string; status: "saved" | "refused" | "retry" };

/** "saved" means that only the answer got lost, and the photo is in the album. */
export type CancelOutcome = { photoId: string; status: "saved" | "cancelled" };
