import "server-only";
import type { ClientSession, ObjectId } from "mongodb";
import { getCollection } from "@/lib/db/client";

export type Role = "admin" | "bride" | "groom" | "manager";

export type Membership = {
  weddingId: ObjectId;
  userId: ObjectId;
  roles: Role[];
  createdAt: Date;
  updatedAt: Date;
};

const memberships = () => getCollection<Membership>("memberships");

/** The person's roles in one wedding, or `null` if they aren't in its team. */
export async function findRoles(
  weddingId: ObjectId,
  userId: ObjectId,
): Promise<Role[] | null> {
  const membership = await memberships().findOne(
    { weddingId, userId },
    { projection: { roles: 1 } },
  );
  return membership?.roles ?? null;
}

/** Every wedding the person belongs to, newest first. */
export async function listMemberships(
  userId: ObjectId,
  transaction?: ClientSession,
): Promise<Pick<Membership, "weddingId" | "roles">[]> {
  return memberships()
    .find(
      { userId },
      { projection: { _id: 0, weddingId: 1, roles: 1 }, session: transaction },
    )
    .sort({ createdAt: -1 })
    .toArray();
}

/** Everyone in a wedding's team, oldest member first. */
export async function listMemberIds(weddingId: ObjectId): Promise<ObjectId[]> {
  const members = await memberships()
    .find({ weddingId }, { projection: { userId: 1 } })
    .sort({ createdAt: 1 })
    .toArray();
  return members.map(({ userId }) => userId);
}

/** Call this inside the transaction that creates the wedding. */
export async function addFirstMember(
  weddingId: ObjectId,
  userId: ObjectId,
  roles: Role[],
  transaction: ClientSession,
): Promise<void> {
  const now = new Date();
  await memberships().insertOne(
    { weddingId, userId, roles, createdAt: now, updatedAt: now },
    { session: transaction },
  );
}
