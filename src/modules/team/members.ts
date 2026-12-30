import "server-only";
import type { ObjectId } from "mongodb";
import { requirePermission } from "@/lib/permissions";
import { findNames } from "@/modules/auth/accounts";
import { listMemberIds } from "./memberships";

export type Member = { userId: ObjectId; name: string };

/** Who tasks can be given to. Managers may see these names too, but nothing else. */
export async function getTeamNames(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<string[]> {
  const access = await requirePermission(userId, weddingId, "tasks");
  return (await listMembers(access.weddingId)).map(({ name }) => name);
}

/** For other modules, which check permission first. Oldest member first. */
export async function listMembers(weddingId: ObjectId): Promise<Member[]> {
  const ids = await listMemberIds(weddingId);
  const names = await findNames(ids);
  return ids.flatMap((userId) => {
    const name = names.get(userId.toHexString());
    return name ? [{ userId, name }] : [];
  });
}
