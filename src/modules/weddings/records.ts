import "server-only";
import { getCollection } from "@/lib/db/client";
import type { TimeZone } from "@/lib/time-zones";

export type WeddingRecord = {
  slug: string;
  brideName: string;
  groomName: string;
  weddingDate: string | null; // empty until the couple decides
  city: string;
  // Weddings from before the edit page asked for these don't have them.
  startTime?: string | null;
  timeZone?: TimeZone;
  venue?: string | null;
  address?: string | null;
  mapUrl?: string | null;
  /** The story's heading, when it isn't "Our story". Older weddings don't have it. */
  storyTitle?: string | null;
  story: string | null;
  couplePhotoKey: string | null;
  theme: string;
  published: boolean;
  youtubeVideoId: string | null;
  customExpenseCategories: string[];
  storageUsedBytes: number;
  storageLimitBytes: number;
  createdAt: Date;
  updatedAt: Date;
  /** Only there to be written by `inTurn`. */
  lastTurnAt?: Date;
};

/** Only for the weddings module. Others call its functions. */
export const weddings = () => getCollection<WeddingRecord>("weddings");
