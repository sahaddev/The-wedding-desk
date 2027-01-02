import "server-only";
import type { Filter, ObjectId } from "mongodb";
import { z } from "zod";
import { todayIn, weddingDaySpan } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { requirePermission } from "@/lib/permissions";
import { viewLink } from "@/lib/r2";
import { AppError } from "@/lib/result";
import { findSlugProblem, tidySlug } from "@/lib/slugs";
import { HOME_TIME_ZONE } from "@/lib/time-zones";
import { optionalText, parseInput } from "@/lib/validation";
import { readYouTubeId, youTubeLink } from "@/lib/youtube";
import { readTheme, THEME_IDS } from "@/themes/themes";
import { type WeddingRecord, weddings } from "./records";
import {
  DEFAULT_STORY_TITLE,
  type LivePage,
  STORY_MAX,
  type WebsiteContent,
  type WebsiteDetails,
  type WebsiteSettings,
} from "./website-types";
import { isTakenSlug } from "./weddings";

const websitePath = (slug: string) => `/w/${slug}`;
const livePath = (slug: string) => `/w/${slug}/live`;

// For the team

const websiteInput = z.object({
  theme: z.enum(THEME_IDS, "Choose a theme"),
  storyTitle: optionalText(60).transform((title) =>
    title === DEFAULT_STORY_TITLE ? null : title,
  ),
  story: optionalText(STORY_MAX),
  youtubeUrl: optionalText(500).transform((value, context) => {
    const id = value && readYouTubeId(value);
    if (value && !id) {
      context.addIssue({
        code: "custom",
        message:
          "Enter a YouTube link to the video itself, such as https://youtube.com/live/…",
      });
    }
    return id || null;
  }),
  slug: z
    .string("Fill this in")
    .transform(tidySlug)
    .superRefine((slug, context) => {
      const problem = findSlugProblem(slug);
      if (problem) context.addIssue({ code: "custom", message: problem });
    }),
});

// What a form started from. It is only compared with what is saved.
const openedInput = z.object({
  opened: z.object({
    theme: z.enum(THEME_IDS),
    storyTitle: z.string().nullable(),
    story: z.string().nullable(),
    youtubeUrl: z.string().nullable(),
    slug: z.string(),
  }),
});

type SavedDetails = z.output<typeof websiteInput>;

const SETTINGS = {
  theme: 1,
  storyTitle: 1,
  story: 1,
  youtubeVideoId: 1,
  slug: 1,
  published: 1,
  couplePhotoKey: 1,
} as const;

const toSettings = (
  record: Pick<WeddingRecord, keyof typeof SETTINGS>,
): WebsiteSettings => ({
  theme: readTheme(record.theme),
  storyTitle: record.storyTitle ?? null,
  story: record.story,
  youtubeUrl: record.youtubeVideoId && youTubeLink(record.youtubeVideoId),
  slug: record.slug,
  isPublished: record.published,
  couplePhotoUrl: record.couplePhotoKey && viewLink(record.couplePhotoKey),
  link: new URL(websitePath(record.slug), getEnv().APP_URL).href,
  liveLink: new URL(livePath(record.slug), getEnv().APP_URL).href,
});

/** The Website page covers both areas, so a role needs both. */
async function requireWebsite(userId: ObjectId, weddingId: ObjectId): Promise<ObjectId> {
  await requirePermission(userId, weddingId, "liveStream");
  return (await requirePermission(userId, weddingId, "website")).weddingId;
}

async function readSettings(weddingId: ObjectId): Promise<WebsiteSettings> {
  const record = await weddings().findOne({ _id: weddingId }, { projection: SETTINGS });
  if (!record) throw new AppError("NOT_FOUND", "We couldn’t find that wedding.");
  return toSettings(record);
}

export async function getWebsiteSettings(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<WebsiteSettings> {
  return readSettings(await requireWebsite(userId, weddingId));
}

/** Finds the wedding only while its website holds these details. */
const holding = (
  weddingId: ObjectId,
  { theme, storyTitle, story, youtubeVideoId, slug }: ReturnType<typeof toFields>,
): Filter<WeddingRecord> => ({
  _id: weddingId,
  // A name that `readTheme` doesn't know counts as the default.
  theme:
    theme === readTheme("") ? { $nin: THEME_IDS.filter((id) => id !== theme) } : theme,
  storyTitle, // `null` also finds a missing one
  story,
  youtubeVideoId,
  slug,
});

const toFields = ({ youtubeUrl, ...details }: SavedDetails) => ({
  ...details,
  youtubeVideoId: youtubeUrl,
});

function readOpened(input: unknown) {
  const { youtubeUrl, ...opened } = parseInput(openedInput, input)
    .opened satisfies WebsiteDetails;
  return { ...opened, youtubeVideoId: youtubeUrl && readYouTubeId(youtubeUrl) };
}

/**
 * Saves the theme, story, live stream and address. `opened` holds what the form started
 * from: if someone else has changed it since, nothing is saved and this throws `CONFLICT`.
 * Guests have the address once the website is published, so it can't change then.
 */
export async function updateWebsite(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<WebsiteSettings> {
  const id = await requireWebsite(userId, weddingId);
  const opened = readOpened(input);
  const fields = toFields(parseInput(websiteInput, input));
  const isNewAddress = fields.slug !== opened.slug;
  try {
    const { matchedCount } = await weddings().updateOne(
      { ...holding(id, opened), ...(isNewAddress && { published: false }) },
      { $set: { ...fields, updatedAt: new Date() } },
    );
    if (matchedCount > 0) return await readSettings(id);
  } catch (error) {
    if (isTakenSlug(error)) throw takenAddress();
    throw error;
  }

  // The same form can arrive again when the first answer got lost on the way back.
  if (await weddings().findOne(holding(id, fields), { projection: { _id: 1 } })) {
    return readSettings(id);
  }
  if (isNewAddress && (await readSettings(id)).isPublished) {
    throw new AppError("CONFLICT", "The website is published now.", {
      slug: "You can’t change this while the website is published",
    });
  }
  throw changedMeanwhile();
}

const takenAddress = () =>
  new AppError("CONFLICT", "This address is already taken.", {
    slug: "This address is already taken",
  });

const changedMeanwhile = () =>
  new AppError("CONFLICT", "Someone else changed the website. Nothing was saved.");

/** Whether this wedding could use an address. */
export async function isAddressFree(
  userId: ObjectId,
  weddingId: ObjectId,
  slug: unknown,
): Promise<boolean> {
  const id = await requireWebsite(userId, weddingId);
  const wanted = parseInput(websiteInput.pick({ slug: true }), { slug }).slug;
  const other = await weddings().findOne(
    { slug: wanted, _id: { $ne: id } },
    { projection: { _id: 1 } },
  );
  return other === null;
}

/**
 * Makes the website public. `opened` holds what the person was looking at, so nobody
 * publishes a story or an address that they haven't seen.
 */
export async function publishWebsite(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<void> {
  const id = await requireWebsite(userId, weddingId);
  const { matchedCount } = await weddings().updateOne(holding(id, readOpened(input)), {
    $set: { published: true, updatedAt: new Date() },
  });
  if (matchedCount > 0) return;
  throw new AppError(
    "CONFLICT",
    "Someone else has just changed the website, so it wasn’t published. Close this, check the page and publish again.",
  );
}

/** Hides the website. Families' links and the live page still work. */
export async function unpublishWebsite(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<void> {
  const id = await requireWebsite(userId, weddingId);
  await weddings().updateOne(
    { _id: id },
    { $set: { published: false, updatedAt: new Date() } },
  );
}

// For guests. Only what these projections name is read, so private details can't slip in.

const CONTENT = {
  theme: 1,
  brideName: 1,
  groomName: 1,
  weddingDate: 1,
  timeZone: 1,
  storyTitle: 1,
  story: 1,
  slug: 1,
  couplePhotoKey: 1,
} as const;

const toContent = (
  record: Pick<WeddingRecord, keyof typeof CONTENT>,
): WebsiteContent => ({
  theme: readTheme(record.theme),
  brideName: record.brideName,
  groomName: record.groomName,
  weddingDate: record.weddingDate,
  daySpan:
    record.weddingDate === null
      ? null
      : weddingDaySpan(record.weddingDate, record.timeZone ?? HOME_TIME_ZONE),
  storyTitle: record.storyTitle ?? DEFAULT_STORY_TITLE,
  story: record.story,
  livePath: livePath(record.slug),
  couplePhotoUrl: record.couplePhotoKey && viewLink(record.couplePhotoKey),
});

/** An address from outside. People may type it with capitals. */
const readSlug = (slug: unknown) => {
  const tidy = typeof slug === "string" ? tidySlug(slug) : "";
  return findSlugProblem(tidy) ? null : tidy;
};

/** The website, or `null` when nobody has this address or it isn't published. */
export async function getPublicWebsite(slug: unknown): Promise<WebsiteContent | null> {
  const wanted = readSlug(slug);
  if (!wanted) return null;
  const record = await weddings().findOne(
    { slug: wanted, published: true },
    { projection: CONTENT },
  );
  return record && toContent(record);
}

export async function getLivePage(
  slug: unknown,
  now = new Date(),
): Promise<LivePage | null> {
  const wanted = readSlug(slug);
  if (!wanted) return null;
  const record = await weddings().findOne(
    { slug: wanted },
    {
      projection: {
        theme: 1,
        brideName: 1,
        groomName: 1,
        weddingDate: 1,
        timeZone: 1,
        youtubeVideoId: 1,
        published: 1,
        slug: 1,
      },
    },
  );
  return (
    record && {
      theme: readTheme(record.theme),
      brideName: record.brideName,
      groomName: record.groomName,
      youtubeVideoId: record.youtubeVideoId,
      isOver:
        record.weddingDate !== null &&
        record.weddingDate < todayIn(record.timeZone ?? HOME_TIME_ZONE, now),
      websitePath: record.published ? websitePath(record.slug) : null,
    }
  );
}

/**
 * For a family's private page, which works before the website is published and also names
 * the city. The exact times and places come from their events instead.
 */
export async function readFamilyWebsite(
  weddingId: ObjectId,
): Promise<WebsiteContent & { city: string }> {
  const record = await weddings().findOne(
    { _id: weddingId },
    { projection: { ...CONTENT, city: 1 } },
  );
  if (!record) throw new AppError("NOT_FOUND", "We couldn’t find that wedding.");
  return { ...toContent(record), city: record.city };
}
