import "server-only";
import type { ClientSession, Filter, ObjectId, WithId } from "mongodb";
import { getCollection } from "@/lib/db/client";

export type Role = "admin" | "bride" | "groom" | "manager";

/** Someone who was added but hasn't joined yet. */
export type Invite = {
  name: string;
  email: string;
  /** When the last email went out. Empty if none could be sent. */
  sentAt: Date | null;
};

export type Membership = {
  weddingId: ObjectId;
  /** While there is an `invite`, this is only a stand-in and opens nothing. */
  userId: ObjectId;
  roles: Role[];
  /** Empty or missing once the person has joined. */
  invite?: Invite | null;
  /**
   * The form that added the person, so sending it twice adds them once. Only the person
   * who created the wedding has none.
   */
  requestId?: string;
  createdAt: Date;
  updatedAt: Date;
};

export const memberships = () => getCollection<Membership>("memberships");

/**
 * An invite gives no access. Every check of what someone may open must include this. It
 * also matches records from before invites existed.
 */
const JOINED: Filter<Membership> = { invite: null };

/** The person's roles in one wedding, or `null` if they aren't in its team. */
export async function findRoles(
  weddingId: ObjectId,
  userId: ObjectId,
): Promise<Role[] | null> {
  const membership = await memberships().findOne(
    { ...JOINED, weddingId, userId },
    { projection: { roles: 1 } },
  );
  return membership?.roles ?? null;
}

/** Whether this person created the wedding, instead of being added to it. */
export const isCreator = ({ requestId }: Pick<Membership, "requestId">) => !requestId;

export type MyMembership = Pick<Membership, "weddingId" | "roles"> & {
  /** False for someone who was added to another person's wedding. */
  isCreator: boolean;
};

/** Every wedding the person belongs to, newest first. */
export async function listMemberships(
  userId: ObjectId,
  transaction?: ClientSession,
): Promise<MyMembership[]> {
  const mine = await memberships()
    .find(
      { ...JOINED, userId },
      { projection: { weddingId: 1, roles: 1, requestId: 1 }, session: transaction },
    )
    .sort({ createdAt: -1 })
    .toArray();
  return mine.map((membership) => ({
    weddingId: membership.weddingId,
    roles: membership.roles,
    isCreator: isCreator(membership),
  }));
}

/** Everyone in a wedding's team, invited people included. Oldest first. */
export async function listTeam(
  weddingId: ObjectId,
  transaction?: ClientSession,
): Promise<WithId<Membership>[]> {
  return memberships()
    .find({ weddingId }, { session: transaction })
    .sort({ createdAt: 1 })
    .toArray();
}

/**
 * Makes changes to one team wait their turn, by touching everyone with full access who has
 * joined. Without it, two admins could remove each other at the same moment.
 */
export async function holdTeam(
  weddingId: ObjectId,
  transaction: ClientSession,
): Promise<void> {
  await memberships().updateMany(
    { ...JOINED, weddingId, roles: { $in: ["admin", "bride", "groom"] } },
    { $set: { updatedAt: new Date() } },
    { session: transaction },
  );
}

/** For the person who creates the wedding, inside that transaction. */
export async function addFirstMember(
  weddingId: ObjectId,
  userId: ObjectId,
  roles: Role[],
  transaction: ClientSession,
): Promise<void> {
  const now = new Date();
  await memberships().insertOne(
    { weddingId, userId, roles, invite: null, createdAt: now, updatedAt: now },
    { session: transaction },
  );
}
