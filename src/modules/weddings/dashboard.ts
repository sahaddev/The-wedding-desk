import "server-only";
import type { ObjectId } from "mongodb";
import { hasPermission, requirePermission } from "@/lib/permissions";
import type { Role } from "@/modules/team/memberships";
import { getWedding, type Wedding } from "./weddings";

export type Dashboard = {
  wedding: Wedding;
  /** The role to show by the person's name. A bride is also an admin, but reads "Bride". */
  role: Role;
  seesExpenses: boolean;
  seesTeam: boolean;
};

const ROLES_BY_IMPORTANCE: readonly Role[] = ["bride", "groom", "admin", "manager"];

/**
 * What the dashboard and the menu show. Events and tasks come from their own modules.
 * Invitations and expenses add their figures here when they are built. The total spent must then be left out for managers.
 */
export async function getDashboard(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<Dashboard> {
  const { roles } = await requirePermission(userId, weddingId, "wedding");
  return {
    wedding: await getWedding(userId, weddingId),
    role: ROLES_BY_IMPORTANCE.find((role) => roles.includes(role)) ?? "manager",
    seesExpenses: hasPermission(roles, "expenses"),
    seesTeam: hasPermission(roles, "teamMembers"),
  };
}
