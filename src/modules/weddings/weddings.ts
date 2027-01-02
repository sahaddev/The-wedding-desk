import "server-only";
import { randomInt } from "node:crypto";
import {
  type ClientSession,
  type Filter,
  MongoServerError,
  type ObjectId,
} from "mongodb";
import { z } from "zod";
import { withTransaction } from "@/lib/db/client";
import { objectId } from "@/lib/ids";
import { requirePermission } from "@/lib/permissions";
import { AppError } from "@/lib/result";
import { HOME_TIME_ZONE, TIME_ZONES, type TimeZone } from "@/lib/time-zones";
import {
  clockTime,
  optionalMapLink,
  optionalText,
  parseInput,
  text,
  upcomingDay,
} from "@/lib/validation";
import { holdAccount } from "@/modules/auth/accounts";
import {
  addFirstMember,
  findRoles,
  listMemberships,
  type Role,
} from "@/modules/team/memberships";
import { DEFAULT_THEME } from "@/themes/themes";
import { type WeddingRecord, weddings } from "./records";

/** What onboarding asks. */
export type FirstDetails = {
  brideName: string;
  groomName: string;
  weddingDate: string | null;
  city: string;
};

/**
 * What the team can edit. The exact time and place are for the team, and later for
 * invited families. The public website must never show them.
 */
export type WeddingDetails = FirstDetails & {
  startTime: string | null; // like `17:30`, where the wedding is
  timeZone: TimeZone;
  venue: string | null;
  address: string | null;
  mapUrl: string | null;
};

export type Wedding = WeddingDetails & { id: string };

const STORAGE_LIMIT_BYTES = 2 * 1024 ** 3;

const ROLES_OF_CREATOR = {
  bride: ["bride", "admin"],
  groom: ["groom", "admin"],
  family: ["admin"],
} satisfies Record<string, Role[]>;

/**
 * What onboarding and the edit page both ask. A date can be today or later, where the
 * wedding is. `savedDate` may stay as it is after the
 * wedding day has passed, so the other details can still be corrected.
 */
const weddingDetails = (timeZone: TimeZone, savedDate: string | null = null) =>
  z.object({
    brideName: text(100),
    groomName: text(100),
    weddingDate: upcomingDay(timeZone, savedDate).nullable(),
    city: text(100),
  });

const editedDetails = (timeZone: TimeZone, savedDate: string | null) =>
  weddingDetails(timeZone, savedDate)
    .extend({
      startTime: clockTime.nullable(),
      timeZone: z.enum(TIME_ZONES, "Choose a time zone"),
      venue: optionalText(150),
      address: optionalText(300),
      mapUrl: optionalMapLink,
    })
    // A time means nothing without a day.
    .transform((details) =>
      details.weddingDate ? details : { ...details, startTime: null },
    );

const createWeddingInput = weddingDetails(HOME_TIME_ZONE).extend({
  // Chosen by the browser, so sending the same form again can't make a second wedding.
  // That matters because a wedding can't be deleted.
  weddingId: objectId,
  creatorIs: z.enum(["bride", "groom", "family"], "Choose one to continue"),
});

/**
 * Creates the wedding and makes its creator an admin. Each person can create one. Weddings
 * that someone else added them to don't count.
 *
 * It adds no tasks, because the Tasks page offers the ready-made ones instead. It accepts
 * people whose email isn't verified, because verification isn't built yet.
 */
export async function createWedding(
  userId: ObjectId,
  input: unknown,
): Promise<{ weddingId: string }> {
  const { weddingId, creatorIs, ...details } = parseInput(createWeddingInput, input);
  const now = new Date();
  const create = (slug: string) =>
    withTransaction(async (transaction) => {
      // Two different forms sent at the same moment can't both pass the check below.
      await holdAccount(userId, transaction);
      const mine = await listMemberships(userId, transaction);
      if (mine.some((membership) => membership.weddingId.equals(weddingId))) return;
      if (mine.some(({ isCreator }) => isCreator)) {
        throw new AppError(
          "CONFLICT",
          "You already have a wedding, so you can’t create another one.",
        );
      }
      await weddings().insertOne(
        {
          _id: weddingId,
          ...details,
          startTime: null,
          timeZone: HOME_TIME_ZONE,
          venue: null,
          address: null,
          mapUrl: null,
          slug,
          storyTitle: null,
          story: null,
          couplePhotoKey: null,
          theme: DEFAULT_THEME,
          published: false,
          youtubeVideoId: null,
          customExpenseCategories: [],
          storageUsedBytes: 0,
          storageLimitBytes: STORAGE_LIMIT_BYTES,
          createdAt: now,
          updatedAt: now,
        },
        { session: transaction },
      );
      await addFirstMember(weddingId, userId, ROLES_OF_CREATOR[creatorIs], transaction);
    });
  try {
    try {
      await create(await findFreeSlug(details));
    } catch (error) {
      if (!isTakenSlug(error)) throw error;
      // Another couple with the same names got it a moment earlier.
      await create(randomSlug(details));
    }
  } catch (error) {
    const isDuplicate = error instanceof MongoServerError && error.code === 11000;
    if (!isDuplicate) throw error;
    // The same form arrived twice, so the wedding is already there.
    if (!(await findRoles(weddingId, userId))) {
      throw new AppError("CONFLICT", "We couldn’t create the wedding. Please try again.");
    }
  }
  return { weddingId: weddingId.toHexString() };
}

/** One wedding, for its team only. */
export async function getWedding(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<Wedding> {
  const access = await requirePermission(userId, weddingId, "wedding");
  const record = await weddings().findOne(
    { _id: access.weddingId },
    { projection: SHOWN },
  );
  if (!record) throw new AppError("NOT_FOUND", "We couldn’t find that wedding.");
  return toWedding(record);
}

// The details an edit form started from, only ever compared with the saved ones. They
// aren't checked further, because a saved date may break a newer rule.
const openedDetails = z.object({
  opened: z.object({
    brideName: z.string(),
    groomName: z.string(),
    weddingDate: z.string().nullable(),
    city: z.string(),
    startTime: z.string().nullable(),
    timeZone: z.enum(TIME_ZONES),
    venue: z.string().nullable(),
    address: z.string().nullable(),
    mapUrl: z.string().nullable(),
  }),
});

/** Finds a wedding only while it holds these details. A missing field counts as empty. */
const holding = (
  weddingId: ObjectId,
  { timeZone, ...details }: WeddingDetails,
): Filter<WeddingRecord> => ({
  _id: weddingId,
  ...details,
  ...(timeZone === HOME_TIME_ZONE
    ? { $or: [{ timeZone }, { timeZone: { $exists: false } }] }
    : { timeZone }),
});

/**
 * Saves the details from the edit page. The whole team may do this.
 *
 * `opened` holds the details the form started from. If someone else has changed them
 * since, nothing is saved and this throws `CONFLICT`. It compares the details, not
 * `updatedAt`, so changes elsewhere in the wedding don't get in the way.
 *
 * The app calls this through the events module, which keeps the Wedding event right.
 */
export async function updateWedding(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
  transaction?: ClientSession,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "wedding");
  const { opened } = parseInput(openedDetails, input);
  // The date follows the time zone being saved. A wrong one gets its own message below.
  const chosen = z.object({ timeZone: z.enum(TIME_ZONES) }).safeParse(input);
  const timeZone = chosen.data?.timeZone ?? opened.timeZone;
  const details = parseInput(editedDetails(timeZone, opened.weddingDate), input);
  const { matchedCount } = await weddings().updateOne(
    holding(access.weddingId, opened),
    { $set: { ...details, updatedAt: new Date() } },
    { session: transaction },
  );
  if (matchedCount > 0) return;

  // The same form can arrive again when the first answer got lost on the way back.
  const alreadySaved = await weddings().findOne(holding(access.weddingId, details), {
    projection: { _id: 1 },
    session: transaction,
  });
  if (!alreadySaved) {
    throw new AppError(
      "CONFLICT",
      "Someone else changed these details. Nothing was saved.",
    );
  }
}

/** For the team module's invites, which people open without being in the team yet. */
export async function readCoupleNames(
  weddingId: ObjectId,
): Promise<Pick<Wedding, "brideName" | "groomName">> {
  const record = await weddings().findOne(
    { _id: weddingId },
    { projection: { brideName: 1, groomName: 1 } },
  );
  if (!record) throw new AppError("NOT_FOUND", "We couldn’t find that wedding.");
  return { brideName: record.brideName, groomName: record.groomName };
}

/** The details that the Wedding event shows and changes too. They are saved only here. */
export type SharedDetails = Pick<
  WeddingDetails,
  "weddingDate" | "startTime" | "venue" | "mapUrl"
>;

/** For the events module, which checks permission first. */
export async function readSharedDetails(
  weddingId: ObjectId,
  transaction?: ClientSession,
): Promise<SharedDetails & Pick<Wedding, "timeZone">> {
  const record = await weddings().findOne(
    { _id: weddingId },
    { projection: SHOWN, session: transaction },
  );
  if (!record) throw new AppError("NOT_FOUND", "We couldn’t find that wedding.");
  const { weddingDate, startTime, venue, mapUrl, timeZone } = toWedding(record);
  return { weddingDate, startTime, venue, mapUrl, timeZone };
}

/** For the events module: the weddings whose own date is one of these days. */
export const listWeddingsOn = (days: string[]): Promise<ObjectId[]> =>
  weddings().distinct("_id", { weddingDate: { $in: days } });

/** For the events module. Compare the saved details in the same transaction first. */
export async function saveSharedDetails(
  weddingId: ObjectId,
  { weddingDate, startTime, venue, mapUrl }: SharedDetails,
  transaction: ClientSession,
): Promise<void> {
  await weddings().updateOne(
    { _id: weddingId },
    { $set: { weddingDate, startTime, venue, mapUrl, updatedAt: new Date() } },
    { session: transaction },
  );
}

/**
 * Runs `work` in a transaction, one at a time for each wedding. It is for a check that
 * reads other records before saving, such as "is this number new?". Two people could
 * otherwise both pass it at the same moment. Writing to the same wedding makes the
 * database start the later one again, and it then sees what the first one saved.
 */
export function inTurn<T>(
  weddingId: ObjectId,
  work: (transaction: ClientSession) => Promise<T>,
): Promise<T> {
  return withTransaction(async (transaction) => {
    await weddings().updateOne(
      { _id: weddingId },
      { $set: { lastTurnAt: new Date() } },
      { session: transaction },
    );
    return work(transaction);
  });
}

/**
 * For the photos module. Takes space for a photo before its upload, and throws
 * `STORAGE_FULL` when it doesn't fit. Check and change are one update, so photos sent at
 * the same moment can't pass the limit together.
 */
export async function reserveStorage(
  weddingId: ObjectId,
  bytes: number,
  transaction: ClientSession,
): Promise<void> {
  const { matchedCount } = await weddings().updateOne(
    {
      _id: weddingId,
      $expr: { $lte: [{ $add: ["$storageUsedBytes", bytes] }, "$storageLimitBytes"] },
    },
    { $inc: { storageUsedBytes: bytes } },
    { session: transaction },
  );
  if (matchedCount === 0) {
    throw new AppError("STORAGE_FULL", "There is no space left for more photos.");
  }
}

/** For the photos module, together with deleting the photos that used the space. */
export async function releaseStorage(
  weddingId: ObjectId,
  bytes: number,
  transaction: ClientSession,
): Promise<void> {
  await weddings().updateOne(
    { _id: weddingId },
    [
      {
        $set: {
          storageUsedBytes: { $max: [0, { $subtract: ["$storageUsedBytes", bytes] }] },
        },
      },
    ],
    { session: transaction },
  );
}

/** For the photos module, which checks permission or a link first. */
export async function readStorage(
  weddingId: ObjectId,
): Promise<{ usedBytes: number; limitBytes: number }> {
  const record = await weddings().findOne(
    { _id: weddingId },
    { projection: { storageUsedBytes: 1, storageLimitBytes: 1 } },
  );
  if (!record) throw new AppError("NOT_FOUND", "We couldn’t find that wedding.");
  return { usedBytes: record.storageUsedBytes, limitBytes: record.storageLimitBytes };
}

/** For the photos module. Returns the file that the new one replaces. */
export async function swapCouplePhoto(
  weddingId: ObjectId,
  key: string | null,
  transaction: ClientSession,
): Promise<string | null> {
  const before = await weddings().findOneAndUpdate(
    { _id: weddingId },
    { $set: { couplePhotoKey: key, updatedAt: new Date() } },
    { session: transaction, projection: { couplePhotoKey: 1 }, returnDocument: "before" },
  );
  return before?.couplePhotoKey ?? null;
}

export type MyWedding = Wedding & { isCreator: boolean; isCouple: boolean };

/**
 * Whether to offer creating a wedding. Not to a bride or groom that family added, who has
 * their wedding already, although the rule in `createWedding` would allow it.
 */
export const lacksOwnWedding = (mine: MyWedding[]) =>
  !mine.some(({ isCreator, isCouple }) => isCreator || isCouple);

/** The weddings this person belongs to, newest first. */
export async function getMyWeddings(userId: ObjectId): Promise<MyWedding[]> {
  const mine = await listMemberships(userId);
  if (mine.length === 0) return [];
  const ids = mine.map(({ weddingId }) => weddingId);
  const records = await weddings()
    .find({ _id: { $in: ids } }, { projection: SHOWN })
    .toArray();
  const byId = new Map(records.map((record) => [record._id.toHexString(), record]));
  return mine.flatMap(({ weddingId, roles, isCreator }) => {
    const record = byId.get(weddingId.toHexString());
    const isCouple = roles.includes("bride") || roles.includes("groom");
    return record ? [{ ...toWedding(record), isCreator, isCouple }] : [];
  });
}

const SHOWN = {
  brideName: 1,
  groomName: 1,
  weddingDate: 1,
  city: 1,
  startTime: 1,
  timeZone: 1,
  venue: 1,
  address: 1,
  mapUrl: 1,
} as const;

function toWedding(
  record: Pick<WeddingRecord, keyof typeof SHOWN> & { _id: ObjectId },
): Wedding {
  return {
    id: record._id.toHexString(),
    brideName: record.brideName,
    groomName: record.groomName,
    weddingDate: record.weddingDate,
    city: record.city,
    startTime: record.startTime ?? null,
    timeZone: record.timeZone ?? HOME_TIME_ZONE,
    venue: record.venue ?? null,
    address: record.address ?? null,
    mapUrl: record.mapUrl ?? null,
  };
}

/** Someone else's website has this address already. */
export const isTakenSlug = (error: unknown) =>
  error instanceof MongoServerError &&
  error.code === 11000 &&
  Object.hasOwn((error.keyPattern as object | undefined) ?? {}, "slug");

/**
 * A website address such as `ananya-kabir`, or `ananya-kabir-2027` when another couple has
 * that one. The team can change it until the website is published.
 */
async function findFreeSlug(details: FirstDetails): Promise<string> {
  const names = slugNames(details);
  if (!names) return randomSlug(details);
  const { weddingDate } = details;
  const wanted = [names, ...(weddingDate ? [`${names}-${weddingDate.slice(0, 4)}`] : [])];
  const taken = await weddings()
    .find({ slug: { $in: wanted } }, { projection: { slug: 1 } })
    .toArray();
  const free = wanted.find((slug) => !taken.some((other) => other.slug === slug));
  return free ?? randomSlug(details);
}

const SLUG_CHARACTERS = "abcdefghjkmnpqrstuvwxyz23456789"; // none that look alike

/** An address that nobody has, such as `ananya-kabir-7kq2xd`. */
function randomSlug(details: FirstDetails): string {
  const ending = Array.from(
    { length: 6 },
    () => SLUG_CHARACTERS[randomInt(SLUG_CHARACTERS.length)],
  ).join("");
  return `${slugNames(details) ?? "wedding"}-${ending}`;
}

/** `ananya-kabir`, or `null` for names in other scripts, which have no simple Latin form. */
function slugNames({ brideName, groomName }: FirstDetails): string | null {
  const names = [brideName, groomName].map((name) =>
    name
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 30)
      .replace(/^-+|-+$/g, ""),
  );
  return names.every(Boolean) ? names.join("-") : null;
}
