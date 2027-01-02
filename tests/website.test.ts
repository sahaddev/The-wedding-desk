import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getLivePage,
  getPublicWebsite,
  getWebsiteSettings,
  isAddressFree,
  publishWebsite,
  unpublishWebsite,
  updateWebsite,
} from "@/modules/weddings/website";
import { createWedding } from "@/modules/weddings/weddings";
import { readTheme, THEME_IDS } from "@/themes/themes";
import { createTestDatabase } from "./support/database";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const database = createTestDatabase();
const collection = (name: string) => database.db.collection(name);
const VIDEO = "https://www.youtube.com/live/dQw4w9WgXcQ";

beforeEach(async () => {
  await collection("weddings").deleteMany({});
  await collection("memberships").deleteMany({});
});

const BLANK = {
  theme: "green-gold",
  storyTitle: null,
  story: null,
  youtubeUrl: null,
  slug: "tanya-vikram",
};

async function couple(names: Record<string, unknown> = {}) {
  const user = new ObjectId();
  const { weddingId } = await createWedding(user, {
    weddingId: new ObjectId().toHexString(),
    creatorIs: "bride",
    brideName: "Tanya",
    groomName: "Vikram",
    weddingDate: null,
    city: "Jaipur",
    ...names,
  });
  const wedding = new ObjectId(weddingId);
  const save = (changes: Record<string, unknown>, opened: object = BLANK) =>
    updateWebsite(user, wedding, { ...opened, ...changes, opened });
  const publish = (opened: object = BLANK) => publishWebsite(user, wedding, { opened });
  return { user, wedding, save, publish };
}

describe("saving the website", () => {
  it.each(THEME_IDS)("saves the %s theme with everything else", async (theme) => {
    const { user, wedding, save } = await couple();
    const changes = {
      theme,
      storyTitle: "How we met",
      story: "Over coffee.\n\nThen again.",
      youtubeUrl: "youtu.be/dQw4w9WgXcQ",
      slug: " Tanya Weds Vikram ",
    };
    const saved = await save(changes);
    expect(saved).toMatchObject({
      ...changes,
      youtubeUrl: VIDEO,
      slug: "tanya-weds-vikram",
      isPublished: false,
    });
    expect(saved.link).toMatch(/\/w\/tanya-weds-vikram$/);
    expect(saved.liveLink).toMatch(/\/w\/tanya-weds-vikram\/live$/);
    expect(await getWebsiteSettings(user, wedding)).toEqual(saved);
  });

  it("explains each mistake and saves nothing", async () => {
    const { user, wedding, save } = await couple();
    const error = await save({
      theme: "neon",
      storyTitle: "x".repeat(61),
      story: "x".repeat(3001),
      youtubeUrl: "https://vimeo.com/1",
      slug: "tanya/live",
    }).catch((reason) => reason);
    expect(Object.keys(error.fields).sort()).toEqual([
      "slug",
      "story",
      "storyTitle",
      "theme",
      "youtubeUrl",
    ]);
    expect(await getWebsiteSettings(user, wedding)).toMatchObject(BLANK);
  });

  it("keeps what someone else saved meanwhile", async () => {
    const { user, wedding, save } = await couple();
    await save({ story: "First" });
    await expect(save({ story: "Second" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await getWebsiteSettings(user, wedding)).story).toBe("First");
    // The same form arriving twice is not a conflict.
    await expect(save({ story: "First" })).resolves.toMatchObject({ story: "First" });
  });

  it("works on a wedding from before the themes had names", async () => {
    const { user, wedding, save, publish } = await couple();
    await collection("weddings").updateOne(
      { _id: wedding },
      { $set: { theme: "theme-1" }, $unset: { storyTitle: "" } },
    );
    expect(readTheme("theme-1")).toBe("green-gold");
    await publish();
    expect(await save({ theme: "red-gold" })).toMatchObject({ theme: "red-gold" });
    expect((await getWebsiteSettings(user, wedding)).isPublished).toBe(true);
  });
});

describe("the address", () => {
  it("can't be another couple's, even at the same moment", async () => {
    const one = await couple();
    const other = await couple({ brideName: "Meera", groomName: "Aarav" });
    expect(await isAddressFree(other.user, other.wedding, "tanya-vikram")).toBe(false);
    expect(await isAddressFree(one.user, one.wedding, "tanya-vikram")).toBe(true);
    const results = await Promise.allSettled([
      one.save({ slug: "our-day" }),
      other.save({ slug: "our-day" }, { ...BLANK, slug: "meera-aarav" }),
    ]);
    const failed = results.filter(({ status }) => status === "rejected");
    expect(failed).toMatchObject([
      { reason: { code: "CONFLICT", fields: { slug: "This address is already taken" } } },
    ]);
  });

  it("is fixed while the website is published", async () => {
    const { user, wedding, save, publish } = await couple();
    await publish();
    await expect(save({ slug: "new-address" })).rejects.toMatchObject({
      code: "CONFLICT",
      fields: { slug: expect.any(String) },
    });
    await expect(save({ story: "Hello" })).resolves.toMatchObject({ story: "Hello" });
    await unpublishWebsite(user, wedding);
    const opened = { ...BLANK, story: "Hello" };
    await expect(save({ slug: "new-address" }, opened)).resolves.toMatchObject({
      slug: "new-address",
    });
  });
});

describe("what guests see", () => {
  it("shows the website only while it is published", async () => {
    const { user, wedding, publish } = await couple();
    expect(await getPublicWebsite("tanya-vikram")).toBeNull();
    await publish();
    expect(await getPublicWebsite("Tanya-Vikram")).not.toBeNull();
    await unpublishWebsite(user, wedding);
    expect(await getPublicWebsite("tanya-vikram")).toBeNull();
  });

  it("doesn't publish what the person hasn't seen", async () => {
    const { save, publish } = await couple();
    await save({ story: "New" });
    await expect(publish()).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await getPublicWebsite("tanya-vikram")).toBeNull();
  });

  it("has nothing private on the general website", async () => {
    const { wedding, publish } = await couple({ weddingDate: "2030-02-14" });
    await collection("weddings").updateOne(
      { _id: wedding },
      { $set: { startTime: "10:15", venue: "Rose Hall", address: "1 Lake Road" } },
    );
    await publish();
    // The exact shape: a new detail here has to be a decision.
    expect(await getPublicWebsite("tanya-vikram")).toEqual({
      theme: "green-gold",
      brideName: "Tanya",
      groomName: "Vikram",
      weddingDate: "2030-02-14",
      daySpan: {
        startsAt: Date.parse("2030-02-13T18:30:00Z"),
        endsAt: Date.parse("2030-02-14T18:30:00Z"),
      },
      storyTitle: "Our story",
      story: null,
      livePath: "/w/tanya-vikram/live",
      couplePhotoUrl: null,
    });
  });

  it("opens the live page before publishing, without a way to the website", async () => {
    const { save, publish } = await couple();
    const page = {
      theme: "green-gold",
      brideName: "Tanya",
      groomName: "Vikram",
      youtubeVideoId: null,
      isOver: false,
      websitePath: null,
    };
    expect(await getLivePage("tanya-vikram")).toEqual(page);
    const saved = await save({ youtubeUrl: VIDEO });
    await publish({ ...BLANK, youtubeUrl: saved.youtubeUrl });
    expect(await getLivePage("tanya-vikram")).toEqual({
      ...page,
      youtubeVideoId: "dQw4w9WgXcQ",
      websitePath: "/w/tanya-vikram",
    });
  });

  it("knows when the wedding day is over where the wedding is", async () => {
    await couple({ weddingDate: "2030-02-14" });
    const isOverAt = async (time: string) =>
      (await getLivePage("tanya-vikram", new Date(time)))?.isOver;
    expect(await isOverAt("2030-02-14T18:29:00Z")).toBe(false);
    expect(await isOverAt("2030-02-14T18:30:00Z")).toBe(true);
  });

  it.each(["", "nobody-here", "../x", { $ne: null }, null, undefined])(
    "opens nothing for %o",
    async (slug) => {
      const { publish } = await couple();
      await publish();
      expect(await getPublicWebsite(slug)).toBeNull();
      expect(await getLivePage(slug)).toBeNull();
    },
  );
});

describe("who can change the website", () => {
  it("lets a manager in", async () => {
    const { wedding } = await couple();
    const userId = new ObjectId();
    await collection("memberships").insertOne({
      weddingId: wedding,
      userId,
      roles: ["manager"],
    });
    expect(await getWebsiteSettings(userId, wedding)).toMatchObject(BLANK);
  });

  it("keeps out someone from another wedding", async () => {
    const { wedding } = await couple();
    const { user } = await couple({ brideName: "Meera" });
    const attempts = [
      getWebsiteSettings(user, wedding),
      updateWebsite(user, wedding, { ...BLANK, opened: BLANK }),
      publishWebsite(user, wedding, { opened: BLANK }),
      unpublishWebsite(user, wedding),
      isAddressFree(user, wedding, "abc"),
    ];
    for (const result of await Promise.allSettled(attempts)) {
      expect(result).toMatchObject({ reason: { code: "NOT_FOUND" } });
    }
  });
});
