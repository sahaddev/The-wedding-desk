import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import {
  hasPermission,
  type Permission,
  PERMISSIONS,
  requirePermission,
} from "@/lib/permissions";
import type { Role } from "@/modules/team/memberships";
import { createTestDatabase } from "./support/database";

const database = createTestDatabase();

const FULL_ACCESS_ONLY: Permission[] = ["expenses", "teamMembers"];
const ALL = Object.keys(PERMISSIONS) as Permission[];

async function addMember(roles: Role[], weddingId = new ObjectId()) {
  const userId = new ObjectId();
  await database.db.collection("memberships").insertOne({ weddingId, userId, roles });
  return { userId, weddingId };
}

describe("requirePermission", () => {
  it.each<Role>(["admin", "bride", "groom"])(
    "gives the %s every permission",
    async (role) => {
      const { userId, weddingId } = await addMember([role]);
      for (const permission of ALL) {
        const access = await requirePermission(userId, weddingId, permission);
        expect(access.roles).toEqual([role]);
        expect(access.weddingId.equals(weddingId)).toBe(true);
      }
    },
  );

  it.each(ALL)("applies the manager rule for %s", async (permission) => {
    const { userId, weddingId } = await addMember(["manager"]);
    const check = requirePermission(userId, weddingId, permission);
    if (FULL_ACCESS_ONLY.includes(permission)) {
      await expect(check).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    } else {
      await expect(check).resolves.toMatchObject({ roles: ["manager"] });
    }
  });

  it("hides a wedding from an admin of another wedding", async () => {
    const mine = await addMember(["admin"]);
    const other = await addMember(["admin"]);
    for (const permission of ALL) {
      await expect(
        requirePermission(mine.userId, other.weddingId, permission),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
  });

  it("gives the same answer for a wedding that doesn’t exist", async () => {
    const { userId } = await addMember(["admin"]);
    await expect(
      requirePermission(userId, new ObjectId(), "events"),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("requirePermission with bad input", () => {
  it("refuses a query object in place of an ID", async () => {
    const { userId, weddingId } = await addMember(["admin"]);
    const anything = { $ne: null } as unknown as ObjectId;
    for (const [user, wedding] of [
      [userId, anything],
      [anything, weddingId],
    ] as const) {
      await expect(requirePermission(user, wedding, "expenses")).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    }
  });

  it("refuses text or a missing value in place of an ID", async () => {
    const { userId, weddingId } = await addMember(["admin"]);
    for (const bad of [weddingId.toHexString(), undefined, null]) {
      await expect(
        requirePermission(userId, bad as unknown as ObjectId, "events"),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
  });

  it("refuses an unknown role", async () => {
    const { userId, weddingId } = await addMember(["guest" as Role]);
    for (const permission of ALL) {
      await expect(
        requirePermission(userId, weddingId, permission),
      ).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    }
  });

  it.each(["nope", "constructor"])("refuses the unknown permission %s", async (name) => {
    const { userId, weddingId } = await addMember(["admin"]);
    await expect(
      requirePermission(userId, weddingId, name as Permission),
    ).rejects.toMatchObject({ code: "NOT_ALLOWED" });
  });
});

describe("hasPermission", () => {
  it("uses the strongest of several roles", () => {
    expect(hasPermission(["manager", "admin"], "expenses")).toBe(true);
  });

  it("refuses someone with no roles", () => {
    expect(hasPermission([], "events")).toBe(false);
  });
});
