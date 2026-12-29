import "server-only";
import { ObjectId } from "mongodb";
import { findRoles, type Role } from "@/modules/team/memberships";
import { AppError } from "./result";

const FULL_ACCESS: readonly Role[] = ["admin", "bride", "groom"];
const TEAM: readonly Role[] = [...FULL_ACCESS, "manager"];

/** Who may use each area, from the permission tables in the docs. */
export const PERMISSIONS = {
  wedding: TEAM,
  website: TEAM,
  liveStream: TEAM,
  events: TEAM,
  tasks: TEAM,
  invitations: TEAM,
  photos: TEAM,
  vendors: TEAM,
  expenses: FULL_ACCESS, // also covers the dashboard's total spent
  teamMembers: FULL_ACCESS,
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export type WeddingAccess = { weddingId: ObjectId; userId: ObjectId; roles: Role[] };

export function hasPermission(roles: readonly Role[], permission: Permission): boolean {
  if (!Object.hasOwn(PERMISSIONS, permission)) return false;
  return roles.some((role) => PERMISSIONS[permission].includes(role));
}

/**
 * Call this before every team read or change, then use the returned `weddingId` in
 * the query. Someone outside the wedding gets `NOT_FOUND`, so they can't learn that
 * it exists.
 *
 * `userId` must come from the session, never from the browser's input. The login
 * step will add that lookup.
 */
export async function requirePermission(
  userId: ObjectId,
  weddingId: ObjectId,
  permission: Permission,
): Promise<WeddingAccess> {
  // A query object such as `{ $ne: null }` would match other people's records.
  const realIds = userId instanceof ObjectId && weddingId instanceof ObjectId;
  const roles = realIds ? await findRoles(weddingId, userId) : null;
  if (!roles) throw new AppError("NOT_FOUND", "We couldn’t find that wedding.");
  if (!hasPermission(roles, permission)) {
    throw new AppError("NOT_ALLOWED", "Your role doesn’t allow this.");
  }
  return { weddingId, userId, roles };
}
