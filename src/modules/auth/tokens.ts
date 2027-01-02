import "server-only";
import { randomBytes } from "node:crypto";
import type { ClientSession, Filter, ObjectId } from "mongodb";
import { z } from "zod";
import { getCollection } from "@/lib/db/client";
import { AppError } from "@/lib/result";
import { hashToken } from "./sessions";

/** What an emailed link is for: joining a wedding's team, or choosing a new password. */
export type LinkType = "setup" | "reset";

type LinkToken = {
  tokenHash: string;
  /** For `setup`, the ID that the invite holds in the wedding's team. */
  userId: ObjectId;
  type: LinkType;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

const HOUR_IN_MS = 60 * 60 * 1000;
export const LINK_LIFETIME_MS: Record<LinkType, number> = {
  setup: 7 * 24 * HOUR_IN_MS,
  reset: HOUR_IN_MS,
};

const linkTokens = () => getCollection<LinkToken>("authTokens");
const tokenText = z.string().regex(/^[\w-]{43}$/);

/** The token goes only into the email. The database keeps its hash. */
export async function createLinkToken(
  userId: ObjectId,
  type: LinkType,
  transaction?: ClientSession,
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  await linkTokens().insertOne(
    {
      tokenHash: hashToken(token),
      userId,
      type,
      expiresAt: new Date(now.getTime() + LINK_LIFETIME_MS[type]),
      createdAt: now,
      updatedAt: now,
    },
    { session: transaction },
  );
  return token;
}

/** Only finds a link that still works. MongoDB can be a minute late in deleting old ones. */
function working(token: unknown, type: LinkType): Filter<LinkToken> | null {
  const parsed = tokenText.safeParse(token);
  if (!parsed.success) return null;
  return { tokenHash: hashToken(parsed.data), type, expiresAt: { $gt: new Date() } };
}

/** Who a link is for, or `null` once it has ended. Looking doesn't use it up. */
export async function findLinkOwner(
  token: unknown,
  type: LinkType,
): Promise<ObjectId | null> {
  const filter = working(token, type);
  return (filter && (await linkTokens().findOne(filter))?.userId) ?? null;
}

/** Uses up a link, and every other one of its kind for the same person. */
export async function spendLink(
  token: unknown,
  type: LinkType,
  transaction: ClientSession,
): Promise<ObjectId> {
  const filter = working(token, type);
  const link =
    filter && (await linkTokens().findOneAndDelete(filter, { session: transaction }));
  if (!link) throw linkEnded();
  await deleteLinks(link.userId, type, transaction);
  return link.userId;
}

export async function deleteLinks(
  userId: ObjectId,
  type: LinkType,
  transaction?: ClientSession,
): Promise<void> {
  await linkTokens().deleteMany({ userId, type }, { session: transaction });
}

/** For a link whose email never went out. */
export async function forgetLink(token: string): Promise<void> {
  await linkTokens().deleteOne({ tokenHash: hashToken(token) });
}

export const linkEnded = () => new AppError("LINK_EXPIRED", "This link has ended.");
