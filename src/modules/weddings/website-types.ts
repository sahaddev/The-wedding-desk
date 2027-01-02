import type { WeddingDaySpan } from "@/lib/dates";
import type { ThemeId } from "@/themes/themes";

export const DEFAULT_STORY_TITLE = "Our story";
export const STORY_MAX = 3000;

/** What the team's Website page asks. */
export type WebsiteDetails = {
  theme: ThemeId;
  /** `null` for "Our story". */
  storyTitle: string | null;
  story: string | null;
  youtubeUrl: string | null;
  /** The last part of the website's address. */
  slug: string;
};

export type WebsiteSettings = WebsiteDetails & {
  isPublished: boolean;
  /** The website's address and the live page's, as saved now. */
  link: string;
  liveLink: string;
  /** Works for about an hour, like every photo's link. */
  couplePhotoUrl: string | null;
};

/**
 * What everyone with the general link can see. An event's name, date, time or venue must
 * never be added here, nor the city or the time the wedding starts. The wedding day itself
 * is public.
 */
export type WebsiteContent = {
  theme: ThemeId;
  brideName: string;
  groomName: string;
  weddingDate: string | null;
  /** Counts to midnight, because the real start time is private. */
  daySpan: WeddingDaySpan | null;
  storyTitle: string;
  story: string | null;
  /** The path of the page with the live video. */
  livePath: string;
  /** Works for about an hour. The only photo that the general link may show. */
  couplePhotoUrl: string | null;
};

/** The page that plays the live video. It works before the website is published. */
export type LivePage = Pick<WebsiteContent, "theme" | "brideName" | "groomName"> & {
  youtubeVideoId: string | null;
  /** The wedding day has passed where the wedding is. */
  isOver: boolean;
  /** The path of the website, once it is published. */
  websitePath: string | null;
};
