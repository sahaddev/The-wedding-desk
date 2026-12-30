import "server-only";
import type { ObjectId } from "mongodb";
import { requirePermission } from "@/lib/permissions";
import { findPeople } from "@/modules/auth/accounts";
import { listTeam } from "./memberships";

export type Member = { userId: ObjectId; name: string };

/** Who tasks can be given to. Managers may see these names too, but nothing else. */
export async function getTeamNames(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<string[]> {
  const access = await requirePermission(userId, weddingId, "tasks");
  return (await listMembers(access.weddingId)).map(({ name }) => name);
}

/**
 * For other modules, which check permission first. Oldest member first. People who were
 * invited are here too, so tasks can be shared out before they join.
 */
export async function listMembers(weddingId: ObjectId): Promise<Member[]> {
  const team = await listTeam(weddingId);
  const people = await findPeople(team.map(({ userId }) => userId));
  return team.flatMap(({ userId, invite }) => {
    const name = invite?.name ?? people.get(userId.toHexString())?.name;
    return name ? [{ userId, name }] : [];
  });
}
