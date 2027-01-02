import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { ClientSession, ObjectId } from "mongodb";
import { getCollection } from "@/lib/db/client";

type Session = {
  tokenHash: string;
  userId: ObjectId;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

/** What the browser's cookie needs. The token itself is never stored. */
export type NewSession = { token: string; expiresAt: Date };

const THIRTY_DAYS_IN_MS = 30 * 24 * 60 * 60 * 1000;

const sessions = () => getCollection<Session>("sessions");
export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export async function startSession(
  userId: ObjectId,
  transaction?: ClientSession,
): Promise<NewSession> {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + THIRTY_DAYS_IN_MS);
  await sessions().insertOne(
    { tokenHash: hashToken(token), userId, expiresAt, createdAt: now, updatedAt: now },
    { session: transaction },
  );
  return { token, expiresAt };
}

export async function findSessionUserId(token: string): Promise<ObjectId | null> {
  // MongoDB deletes expired sessions about once a minute, so check the time as well.
  const session = await sessions().findOne(
    { tokenHash: hashToken(token), expiresAt: { $gt: new Date() } },
    { projection: { userId: 1 } },
  );
  return session?.userId ?? null;
}

/** Logs a person out everywhere, such as when their password changes. */
export async function endAllSessions(
  userId: ObjectId,
  transaction: ClientSession,
): Promise<void> {
  await sessions().deleteMany({ userId }, { session: transaction });
}

export async function endSession(token: string): Promise<void> {
  await sessions().deleteOne({ tokenHash: hashToken(token) });
}
