import "server-only";
import type { ObjectId } from "mongodb";
import { getCollection } from "@/lib/db/client";

export type Role = "admin" | "bride" | "groom" | "manager";

export type Membership = {
  weddingId: ObjectId;
  userId: ObjectId;
  roles: Role[];
  createdAt: Date;
  updatedAt: Date;
};

/** The person's roles in one wedding, or `null` if they aren't in its team. */
export async function findRoles(
  weddingId: ObjectId,
  userId: ObjectId,
): Promise<Role[] | null> {
  const membership = await getCollection<Membership>("memberships").findOne(
    { weddingId, userId },
    { projection: { roles: 1 } },
  );
  return membership?.roles ?? null;
}
