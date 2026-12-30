import { ObjectId } from "mongodb";
import { beforeEach, expect, it } from "vitest";
import type { Role } from "@/modules/team/memberships";
import { getDashboard } from "@/modules/weddings/dashboard";
import { createWedding } from "@/modules/weddings/weddings";
import { createTestDatabase } from "./support/database";

const database = createTestDatabase();
const memberships = () => database.db.collection("memberships");

beforeEach(async () => {
  await database.db.collection("weddings").deleteMany({});
  await memberships().deleteMany({});
});

async function weddingWith(roles: Role[]) {
  const userId = new ObjectId();
  const { weddingId } = await createWedding(new ObjectId(), {
    weddingId: new ObjectId().toHexString(),
    creatorIs: "family",
    brideName: "Ananya",
    groomName: "Kabir",
    weddingDate: null,
    city: "Udaipur",
  });
  const id = new ObjectId(weddingId);
  await memberships().insertOne({ weddingId: id, userId, roles });
  return { userId, weddingId: id };
}

it.each<[Role[], Role]>([
  [["bride", "admin"], "bride"],
  [["admin", "groom"], "groom"],
  [["admin"], "admin"],
])("gives %j the whole dashboard, as %s", async (roles, role) => {
  const { userId, weddingId } = await weddingWith(roles);
  expect(await getDashboard(userId, weddingId)).toEqual({
    wedding: {
      id: weddingId.toHexString(),
      brideName: "Ananya",
      groomName: "Kabir",
      weddingDate: null,
      city: "Udaipur",
      startTime: null,
      timeZone: "Asia/Kolkata",
      venue: null,
      address: null,
      mapUrl: null,
    },
    role,
    seesExpenses: true,
    seesTeam: true,
  });
});

it("keeps expenses and the team away from managers", async () => {
  const { userId, weddingId } = await weddingWith(["manager"]);
  expect(await getDashboard(userId, weddingId)).toMatchObject({
    role: "manager",
    seesExpenses: false,
    seesTeam: false,
  });
});

it("hides the wedding from people outside its team", async () => {
  const { weddingId } = await weddingWith(["admin"]);
  await expect(getDashboard(new ObjectId(), weddingId)).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
});
