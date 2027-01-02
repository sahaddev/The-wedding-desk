import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createWeddingAction, updateWeddingAction } from "@/app/(team)/weddings/actions";
import { indianToday, latestWeddingDay } from "@/lib/dates";
import {
  createWedding,
  getMyWeddings,
  getWedding,
  updateWedding,
} from "@/modules/weddings/weddings";
import { createTestDatabase } from "./support/database";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const database = createTestDatabase();
const weddings = () => database.db.collection("weddings");
const memberships = () => database.db.collection("memberships");

const inDays = (days: number) => indianToday(new Date(Date.now() + days * 86_400_000));
const NEXT_YEAR = inDays(365);

const answers = (changes: Record<string, unknown> = {}) => ({
  weddingId: new ObjectId().toHexString(),
  creatorIs: "bride",
  brideName: "Ananya",
  groomName: "Kabir",
  weddingDate: NEXT_YEAR,
  city: "Udaipur",
  ...changes,
});

beforeEach(async () => {
  await weddings().deleteMany({});
  await memberships().deleteMany({});
});

describe("createWedding", () => {
  it("saves the wedding with its starting values", async () => {
    const { weddingId } = await createWedding(
      new ObjectId(),
      answers({ brideName: " Ananya " }),
    );
    expect(await weddings().findOne()).toEqual({
      _id: new ObjectId(weddingId),
      slug: "ananya-kabir",
      brideName: "Ananya",
      groomName: "Kabir",
      weddingDate: NEXT_YEAR,
      city: "Udaipur",
      startTime: null,
      timeZone: "Asia/Kolkata",
      venue: null,
      address: null,
      mapUrl: null,
      storyTitle: null,
      story: null,
      couplePhotoKey: null,
      theme: "green-gold",
      published: false,
      youtubeVideoId: null,
      customExpenseCategories: [],
      storageUsedBytes: 0,
      storageLimitBytes: 2_147_483_648,
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date),
    });
  });

  it.each([
    ["bride", ["bride", "admin"]],
    ["groom", ["groom", "admin"]],
    ["family", ["admin"]],
  ])("makes the %s an admin", async (creatorIs, roles) => {
    const userId = new ObjectId();
    const { weddingId } = await createWedding(userId, answers({ creatorIs }));
    expect(await memberships().find().toArray()).toMatchObject([
      { weddingId: new ObjectId(weddingId), userId, roles },
    ]);
  });

  it("allows a date that isn't decided yet, but not a missing one", async () => {
    await createWedding(new ObjectId(), answers({ weddingDate: null }));
    expect(await weddings().findOne()).toMatchObject({ weddingDate: null });
    await expect(
      createWedding(new ObjectId(), answers({ weddingDate: undefined })),
    ).rejects.toMatchObject({ fields: { weddingDate: "Enter a valid date" } });
  });

  it("accepts today and refuses days that have passed", async () => {
    await createWedding(new ObjectId(), answers({ weddingDate: indianToday() }));
    const yesterday = indianToday(new Date(Date.now() - 86_400_000));
    await expect(
      createWedding(new ObjectId(), answers({ weddingDate: yesterday })),
    ).rejects.toMatchObject({ fields: { weddingDate: "Choose today or a later date" } });
  });

  it("accepts the last day allowed and refuses later ones", async () => {
    await createWedding(new ObjectId(), answers({ weddingDate: latestWeddingDay() }));
    for (const weddingDate of [`${latestWeddingDay().slice(0, 4)}-12-32`, "9999-12-31"]) {
      await expect(
        createWedding(new ObjectId(), answers({ weddingDate })),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    }
    const dayAfter = new Date(Date.parse(latestWeddingDay()) + 86_400_000);
    await expect(
      createWedding(
        new ObjectId(),
        answers({ weddingDate: dayAfter.toISOString().slice(0, 10) }),
      ),
    ).rejects.toMatchObject({
      fields: { weddingDate: "Choose a date within the next 5 years" },
    });
    expect(await weddings().countDocuments()).toBe(1);
  });

  it("names each field that is wrong and saves nothing", async () => {
    const wrong = {
      weddingId: "x",
      creatorIs: "guest",
      brideName: "\u200B",
      groomName: { $ne: null },
      weddingDate: "2099-02-30",
      city: "",
    };
    const error = await createWedding(new ObjectId(), wrong).catch((e) => e);
    expect(error).toMatchObject({ code: "INVALID_INPUT" });
    expect(Object.keys(error.fields).sort()).toEqual(Object.keys(wrong).sort());
    expect(await weddings().countDocuments()).toBe(0);
  });

  it("gives names in other scripts a plain address", async () => {
    await createWedding(new ObjectId(), answers({ brideName: "अनन्या" }));
    expect((await weddings().findOne())?.slug).toMatch(/^wedding(-[a-z2-9]{6})?$/);
  });

  it("gives couples with the same names different addresses", async () => {
    const create = () => createWedding(new ObjectId(), answers());
    await create();
    await create();
    await Promise.all([create(), create()]);
    const slugs = (await weddings().find().toArray()).map(({ slug }) => slug);
    expect(new Set(slugs).size).toBe(4);
    expect(slugs).toContain("ananya-kabir");
    expect(slugs).toContain(`ananya-kabir-${NEXT_YEAR.slice(0, 4)}`);
  });
});

describe("sending the same form again", () => {
  it("creates one wedding, even at the same moment", async () => {
    const userId = new ObjectId();
    const form = answers();
    const results = await Promise.all([1, 2, 3].map(() => createWedding(userId, form)));
    expect(results).toEqual(Array(3).fill({ weddingId: form.weddingId }));
    expect(await weddings().countDocuments()).toBe(1);
    expect(await memberships().countDocuments()).toBe(1);
  });

  it("doesn't let someone else join a wedding by reusing its ID", async () => {
    const form = answers();
    await createWedding(new ObjectId(), form);
    await expect(
      createWedding(new ObjectId(), { ...form, brideName: "Someone else" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await memberships().countDocuments()).toBe(1);
    expect(await weddings().findOne()).toMatchObject({ brideName: "Ananya" });
  });
});

describe("one wedding per person", () => {
  it("refuses a second wedding and keeps the first", async () => {
    const userId = new ObjectId();
    const { weddingId } = await createWedding(userId, answers());
    await expect(createWedding(userId, answers())).rejects.toMatchObject({
      code: "CONFLICT",
      message: "You already have a wedding, so you can’t create another one.",
    });
    expect((await getMyWeddings(userId)).map(({ id }) => id)).toEqual([weddingId]);
    expect(await weddings().countDocuments()).toBe(1);
  });

  it("creates only one when different forms arrive at the same moment", async () => {
    const userId = new ObjectId();
    await database.db.collection("users").insertOne({ _id: userId, email: "a@b.test" });
    const results = await Promise.allSettled(
      [1, 2, 3, 4].map(() => createWedding(userId, answers())),
    );
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(await weddings().countDocuments()).toBe(1);
    expect(await memberships().countDocuments()).toBe(1);
  });
});

describe("reading weddings", () => {
  it("shows people only their own, newest first", async () => {
    const [priya, other] = [new ObjectId(), new ObjectId()];
    const first = await createWedding(priya, answers());
    const second = await createWedding(other, answers());
    await createWedding(new ObjectId(), answers());
    await memberships().insertOne({
      weddingId: new ObjectId(second.weddingId),
      userId: priya,
      roles: ["manager"],
      createdAt: new Date(Date.now() + 1000),
    });
    const mine = await getMyWeddings(priya);
    expect(mine.map(({ id }) => id)).toEqual([second.weddingId, first.weddingId]);
    expect(await getMyWeddings(new ObjectId())).toEqual([]);
  });

  it("returns only what the page shows", async () => {
    const userId = new ObjectId();
    const { weddingId } = await createWedding(userId, answers());
    expect(await getWedding(userId, new ObjectId(weddingId))).toEqual({
      id: weddingId,
      brideName: "Ananya",
      groomName: "Kabir",
      weddingDate: NEXT_YEAR,
      city: "Udaipur",
      startTime: null,
      timeZone: "Asia/Kolkata",
      venue: null,
      address: null,
      mapUrl: null,
    });
  });

  it("hides a wedding from people outside its team", async () => {
    const { weddingId } = await createWedding(new ObjectId(), answers());
    await expect(
      getWedding(new ObjectId(), new ObjectId(weddingId)),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("updateWedding", () => {
  const OPENED = {
    brideName: "Ananya",
    groomName: "Kabir",
    weddingDate: NEXT_YEAR as string | null,
    city: "Udaipur",
    startTime: null,
    timeZone: "Asia/Kolkata",
    venue: null,
    address: null,
    mapUrl: null,
  };
  const saved = {
    brideName: "Anaya",
    groomName: "Kabir",
    weddingDate: inDays(30),
    city: "Jaipur",
    startTime: "17:30",
    timeZone: "Asia/Dubai",
    venue: "Lakeview Palace",
    address: "Lake Road\nJaipur 302001",
    mapUrl: "https://maps.app.goo.gl/AbC123",
  };
  const changes = (more: Record<string, unknown> = {}) => ({
    ...saved,
    opened: OPENED,
    ...more,
  });

  async function savedWedding(role = "manager") {
    const { weddingId } = await createWedding(new ObjectId(), answers());
    const userId = new ObjectId();
    const id = new ObjectId(weddingId);
    await memberships().insertOne({ weddingId: id, userId, roles: [role] });
    return { userId, id };
  }

  it("lets the whole team change the details, and nothing else", async () => {
    const { userId, id } = await savedWedding();
    const other = await savedWedding();
    const before = await weddings().findOne({ _id: id });
    await updateWedding(userId, id, changes({ published: true, slug: "x" }));
    expect(await weddings().findOne({ _id: id })).toEqual({
      ...before,
      ...saved,
      updatedAt: expect.any(Date),
    });
    expect(await weddings().findOne({ _id: other.id })).toMatchObject({
      city: "Udaipur",
    });
  });

  it("adds and removes the date", async () => {
    const { userId, id } = await savedWedding();
    const undecided = { ...OPENED, weddingDate: null };
    await updateWedding(userId, id, { ...undecided, opened: OPENED });
    expect(await getWedding(userId, id)).toMatchObject({ weddingDate: null });
    await updateWedding(userId, id, changes({ opened: undecided }));
    expect(await getWedding(userId, id)).toMatchObject({ weddingDate: inDays(30) });
  });

  it("keeps a date that has passed, but doesn't accept a new one", async () => {
    const { userId, id } = await savedWedding();
    const passed = inDays(-10);
    await weddings().updateOne({ _id: id }, { $set: { weddingDate: passed } });
    const opened = { ...OPENED, weddingDate: passed };
    await updateWedding(userId, id, changes({ weddingDate: passed, opened }));
    expect(await getWedding(userId, id)).toMatchObject({ city: "Jaipur" });
    await expect(
      updateWedding(userId, id, changes({ weddingDate: inDays(-9), opened })),
    ).rejects.toMatchObject({ fields: { weddingDate: "Choose today or a later date" } });
  });

  it("makes a saved date that is too far ahead be corrected", async () => {
    const { userId, id } = await savedWedding();
    await weddings().updateOne({ _id: id }, { $set: { weddingDate: "9999-12-31" } });
    const opened = { ...OPENED, weddingDate: "9999-12-31" };
    await expect(
      updateWedding(userId, id, changes({ weddingDate: "9999-12-31", opened })),
    ).rejects.toMatchObject({
      fields: { weddingDate: "Choose a date within the next 5 years" },
    });
    await updateWedding(userId, id, changes({ opened }));
  });

  it("doesn't undo what someone else saved in the meantime", async () => {
    const { userId, id } = await savedWedding();
    const theirs = { ...OPENED, weddingDate: inDays(60) };
    await updateWedding(userId, id, { ...theirs, opened: OPENED });
    await expect(updateWedding(userId, id, changes())).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await getWedding(userId, id)).toMatchObject(theirs);
    await updateWedding(userId, id, changes({ opened: theirs }));
    expect(await getWedding(userId, id)).toMatchObject(saved);
  });

  it("saves only one of two forms sent at the same moment", async () => {
    const { userId, id } = await savedWedding();
    const results = await Promise.allSettled(
      ["Jaipur", "Pune"].map((city) => updateWedding(userId, id, changes({ city }))),
    );
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
  });

  it("accepts the same form again, and ignores changes elsewhere", async () => {
    const { userId, id } = await savedWedding();
    await weddings().updateOne({ _id: id }, { $set: { updatedAt: new Date(0) } });
    await updateWedding(userId, id, changes());
    await updateWedding(userId, id, changes());
    expect(await getWedding(userId, id)).toMatchObject(saved);
  });

  it("works for weddings saved before the time and place were asked for", async () => {
    const { userId, id } = await savedWedding();
    const newer = { startTime: "", timeZone: "", venue: "", address: "", mapUrl: "" };
    await weddings().updateOne({ _id: id }, { $unset: newer });
    expect(await getWedding(userId, id)).toMatchObject(OPENED);
    await updateWedding(userId, id, { ...OPENED, opened: OPENED });
    await weddings().updateOne({ _id: id }, { $unset: newer });
    await updateWedding(userId, id, changes());
    expect(await getWedding(userId, id)).toMatchObject(saved);
  });

  it.each([
    { startTime: "17:30" },
    { timeZone: "Asia/Dubai" },
    { venue: "City Palace" },
    { address: "Lake Road" },
    { mapUrl: "https://maps.app.goo.gl/xyz" },
  ])("notices when someone else saved %o first", async (theirs) => {
    const { userId, id } = await savedWedding();
    await updateWedding(userId, id, { ...OPENED, ...theirs, opened: OPENED });
    await expect(updateWedding(userId, id, changes())).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await getWedding(userId, id)).toMatchObject({ ...OPENED, ...theirs });
  });

  it("checks the time and place, and allows them to be empty", async () => {
    const { userId, id } = await savedWedding();
    const wrong = {
      startTime: "25:00",
      timeZone: "Mars/Base",
      venue: "x".repeat(151),
      address: "x".repeat(301),
      mapUrl: "https://evil.test/maps",
    };
    const error = await updateWedding(userId, id, changes(wrong)).catch((e) => e);
    expect(error).toMatchObject({ code: "INVALID_INPUT" });
    expect(Object.keys(error.fields).sort()).toEqual(Object.keys(wrong).sort());
    await updateWedding(
      userId,
      id,
      changes({ venue: " \u200B ", address: "", mapUrl: "" }),
    );
    expect(await getWedding(userId, id)).toMatchObject({
      venue: null,
      address: null,
      mapUrl: null,
    });
  });

  it("doesn't keep a time without a date", async () => {
    const { userId, id } = await savedWedding();
    await updateWedding(userId, id, changes({ weddingDate: null }));
    expect(await getWedding(userId, id)).toMatchObject({ startTime: null });
  });

  it("refuses a form that doesn't say what it started from", async () => {
    const { userId, id } = await savedWedding();
    for (const opened of [undefined, { ...OPENED, city: { $ne: null } }]) {
      await expect(updateWedding(userId, id, changes({ opened }))).rejects.toMatchObject({
        code: "INVALID_INPUT",
      });
    }
    expect(await getWedding(userId, id)).toMatchObject({ city: "Udaipur" });
  });

  it("refuses people outside the team and people not logged in", async () => {
    const { id } = await savedWedding();
    await expect(updateWedding(new ObjectId(), id, changes())).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(await updateWeddingAction(id.toHexString(), changes())).toMatchObject({
      ok: false,
      error: { code: "NOT_LOGGED_IN" },
    });
    expect(await weddings().findOne({ _id: id })).toMatchObject({ city: "Udaipur" });
  });
});

it("refuses to create a wedding for someone who isn't logged in", async () => {
  expect(await createWeddingAction(answers())).toMatchObject({
    ok: false,
    error: { code: "NOT_LOGGED_IN" },
  });
  expect(await weddings().countDocuments()).toBe(0);
});
