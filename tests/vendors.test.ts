import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createVendorAction,
  deleteVendorAction,
  getLatestVendorAction,
  updateVendorAction,
} from "@/app/(team)/weddings/[id]/vendors/actions";
import { checkPhone, readPhone, toDialled } from "@/lib/phone";
import {
  countVendors,
  createVendor,
  deleteVendor,
  getVendor,
  getVendorChoices,
  getVendors,
  updateVendor,
} from "@/modules/vendors/vendors";
import type { Role } from "@/modules/team/memberships";
import { createWedding } from "@/modules/weddings/weddings";
import { createTestDatabase } from "./support/database";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const database = createTestDatabase();
const collection = (name: string) => database.db.collection(name);
const vendors = () => collection("vendors");

const CATERER = {
  name: "Lakshmi Caterers",
  category: "Food",
  phone: "98765 43210",
  note: "Ask for Suresh",
};
const form = (changes: Record<string, unknown> = {}) => ({
  ...CATERER,
  vendorId: new ObjectId().toHexString(),
  ...changes,
});

async function team(role: Role = "manager") {
  const { weddingId } = await createWedding(new ObjectId(), {
    weddingId: new ObjectId().toHexString(),
    creatorIs: "family",
    brideName: "Ananya",
    groomName: "Kabir",
    weddingDate: null,
    city: "Udaipur",
  });
  const user = new ObjectId();
  const wedding = new ObjectId(weddingId);
  await collection("memberships").insertOne({
    weddingId: wedding,
    userId: user,
    roles: [role],
  });
  const add = async (changes?: Record<string, unknown>) =>
    new ObjectId((await createVendor(user, wedding, form(changes))).vendorId);
  return { user, wedding, add };
}

beforeEach(async () => {
  const names = ["vendors", "expenses", "weddings", "memberships"];
  await Promise.all(names.map((name) => collection(name).deleteMany({})));
});

describe("phone numbers", () => {
  it.each([
    ["9876543210", "98765 43210", "9876543210"],
    ["+91-98765-43210", "+91 98765 43210", "+919876543210"],
    ["098765 43210", "098765 43210", "09876543210"],
    [" 080  2345 6789 ", "080 2345 6789", "08023456789"],
    ["919876543210", "+91 98765 43210", "+919876543210"],
    ["0091 98765 43210", "+91 98765 43210", "+919876543210"],
    ["+91 22 2345 6789", "+91 22 2345 6789", "+912223456789"],
    ["80 2345 6789", "80234 56789", "8023456789"],
    ["22 2345 6789", "22 2345 6789", "2223456789"],
    ["2345 6789", "2345 6789", "23456789"],
    ["1800 123 4567", "1800 123 4567", "18001234567"],
    ["022-2345-6789", "022-2345-6789", "02223456789"],
    ["04742 123456", "04742 123456", "04742123456"],
    ["0065 9123 4567", "0065 9123 4567", "006591234567"],
    ["+65 9123 4567", "+65 9123 4567", "+6591234567"],
    ["+44 (0)20 7946 0958", "+44 20 7946 0958", "+442079460958"],
    ["+44(0)2079460958", "+44 2079460958", "+442079460958"],
    ["0044 (0) 20 7946 0958", "0044 20 7946 0958", "00442079460958"],
    ["+91 (0)98765 43210", "+91 98765 43210", "+919876543210"],
    ["\u202A+91 98765 43210\u202C", "+91 98765 43210", "+919876543210"],
    ["98765\u200E 43210", "98765 43210", "9876543210"],
    ["+1 (212) 555-0123", "+1 (212) 555-0123", "+12125550123"],
  ])("tidies %j", (typed, shown, dialled) => {
    expect(readPhone(typed)).toBe(shown);
    expect(readPhone(shown)).toBe(shown);
    expect(toDialled(shown)).toBe(dialled);
  });

  it.each([
    "",
    "12345",
    "98765 4321o",
    "98765 43210 / 98765 43211",
    "++919876543210",
    "-",
  ])("refuses %j", (typed) => expect(readPhone(typed)).toBeNull());
});

it.each([
  "98765 4321",
  "98765432101",
  "91987654321",
  "+91 98765 4321",
  "098765 4321",
  "098765 432101",
  "080 2345 678",
  "7",
  "6543210",
])("refuses %j, which can't be a whole number", (typed) =>
  expect(checkPhone(typed)).toHaveProperty("problem"),
);

describe("a number that is already saved", () => {
  const saved = "You already have this number saved as Lakshmi Caterers";

  it("is refused when two people save it at the same moment", async () => {
    const { user, wedding, add } = await team();
    const added = await Promise.allSettled(
      ["98765 43210", "+91 98765 43210", "098765 43210"].map((phone) => add({ phone })),
    );
    expect(added.filter(({ status }) => status === "fulfilled")).toHaveLength(1);

    const phones = ["98765 43211", "98765 43212"];
    const ids = await Promise.all(phones.map((phone) => add({ phone })));
    const changed = await Promise.allSettled(
      ids.map(async (id) =>
        updateVendor(user, wedding, id, {
          ...CATERER,
          phone: "98765 43213",
          opened: { ...CATERER, phone: phones[ids.indexOf(id)] },
        }),
      ),
    );
    expect(changed.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    const numbers = (await getVendors(user, wedding)).map(({ phone }) => phone);
    expect(new Set(numbers).size).toBe(3);
  });
  const refusal = { code: "INVALID_INPUT", fields: { phone: saved } };

  it.each(["9876543210", "+91 98765 43210", "919876543210", "098765 43210"])(
    "is refused as %j, for a new vendor and for a changed one",
    async (phone) => {
      const { user, wedding, add } = await team();
      await add();
      await expect(add({ name: "Other", phone })).rejects.toMatchObject(refusal);
      const other = { ...CATERER, name: "Other", phone: "98765 43211" };
      const id = await add(other);
      await expect(
        updateVendor(user, wedding, id, { ...other, phone, opened: other }),
      ).rejects.toMatchObject(refusal);
      expect(await countVendors(user, wedding)).toBe(2);
    },
  );

  it("doesn't matter in another wedding, or for vendors that share one already", async () => {
    const { user, wedding, add } = await team();
    await add();
    await (await team()).add();
    const id = await add({ phone: "98765 43211" });
    await vendors().updateOne({ _id: id }, { $set: { phone: CATERER.phone } });
    await updateVendor(user, wedding, id, { ...CATERER, note: "New", opened: CATERER });
    expect(await getVendor(user, wedding, id)).toMatchObject({ note: "New" });
  });
});

describe("vendors", () => {
  it.each<Role>(["manager", "admin", "bride", "groom"])(
    "can be saved by the %s",
    async (role) => {
      const { user, wedding, add } = await team(role);
      const id = await add({ phone: "9876543210" });
      expect(await getVendors(user, wedding)).toEqual([
        { id: id.toHexString(), ...CATERER },
      ]);
    },
  );

  it.each([
    [{ name: "\u200b" }, { name: "Fill this in" }],
    [{ category: "" }, { category: "Fill this in" }],
    [{ phone: "" }, { phone: "Fill this in" }],
    [{ phone: "call me" }, { phone: "Enter one phone number, such as 98765 43210" }],
    [{ note: "x".repeat(301) }, { note: "Use 300 characters or fewer" }],
  ])("refuses %j and saves nothing", async (changes, fields) => {
    const { add } = await team();
    await expect(add(changes)).rejects.toMatchObject({ code: "INVALID_INPUT", fields });
    expect(await vendors().countDocuments()).toBe(0);
  });

  it("adds one when the same form arrives more than once", async () => {
    const { user, wedding } = await team();
    const sent = form();
    await Promise.all([1, 2, 3].map(() => createVendor(user, wedding, sent)));
    expect(await countVendors(user, wedding)).toBe(1);
  });

  it("lists them by name, and keeps one spelling of a category", async () => {
    const { user, wedding, add } = await team();
    await add({ name: "Zoya Events", category: "horse and band" });
    await add({ name: "arjun", category: "Horse  and BAND", phone: "98765 43211" });
    const list = await getVendors(user, wedding);
    expect(list.map(({ name }) => name)).toEqual(["arjun", "Zoya Events"]);
    expect(new Set(list.map(({ category }) => category))).toEqual(
      new Set(["Horse and band"]),
    );
    expect((await getVendorChoices(user, wedding)).categories.at(-1)).toBe(
      "Horse and band",
    );
  });

  it("lets the capitals of its own category be corrected", async () => {
    const { user, wedding, add } = await team();
    const id = await add({ category: "dj" });
    const opened = { ...CATERER, category: "Dj" };
    await updateVendor(user, wedding, id, { ...opened, category: "DJ", opened });
    expect((await getVendor(user, wedding, id)).category).toBe("DJ");
  });

  it("calls the right number for one saved with a 0 in brackets earlier", () =>
    expect(toDialled("+44 (0)20 7946 0958")).toBe("+442079460958"));

  it("never undoes someone else's change, and says when it was deleted", async () => {
    const { user, wedding, add } = await team();
    const id = await add();
    const theirs = { ...CATERER, phone: "98765 00000" };
    await updateVendor(user, wedding, id, { ...theirs, opened: CATERER });
    await updateVendor(user, wedding, id, { ...theirs, opened: CATERER }); // sent twice
    const mine = { ...CATERER, note: "Mine", opened: CATERER };
    await expect(updateVendor(user, wedding, id, mine)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await getVendor(user, wedding, id)).toMatchObject(theirs);
    await deleteVendor(user, wedding, id);
    await expect(updateVendor(user, wedding, id, mine)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("other people", () => {
  it("can't see or change a wedding's vendors, also with their own wedding's ID", async () => {
    const mine = await team();
    const other = await team("admin");
    const id = await mine.add();
    const before = await vendors().find().toArray();
    const change = { ...CATERER, name: "Theirs", opened: CATERER };
    for (const attempt of [
      () => getVendors(other.user, mine.wedding),
      () => countVendors(other.user, mine.wedding),
      () => getVendorChoices(other.user, mine.wedding),
      () => createVendor(other.user, mine.wedding, form()),
      () => deleteVendor(other.user, mine.wedding, id),
      () => getVendor(other.user, other.wedding, id),
      () => updateVendor(other.user, other.wedding, id, change),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
    await deleteVendor(other.user, other.wedding, id);
    await expect(other.add({ vendorId: id.toHexString() })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await vendors().find().toArray()).toEqual(before);
  });

  it("must log in before any action", async () => {
    const ids = [new ObjectId().toHexString(), new ObjectId().toHexString()] as const;
    for (const result of await Promise.all([
      createVendorAction(ids[0], form()),
      updateVendorAction(...ids, {}),
      deleteVendorAction(...ids),
      getLatestVendorAction(...ids),
    ])) {
      expect(result).toMatchObject({ ok: false, error: { code: "NOT_LOGGED_IN" } });
    }
  });
});
