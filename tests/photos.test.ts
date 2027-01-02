import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadBackTo, mergeNewest } from "@/app/_photos/use-photo-list";
import { indianToday } from "@/lib/dates";
import { readJpegSize } from "@/lib/jpeg";
import { downloadLink, uploadLink, viewLink } from "@/lib/r2";
import {
  createEvent,
  deleteEvent,
  getUploadLinks,
  replaceEventQr,
} from "@/modules/events/events";
import {
  getFamilyPage,
  getFamilyPhotoDownload,
  getFamilyPhotos,
} from "@/modules/invitations/family";
import { createInvitation, deleteInvitation } from "@/modules/invitations/invitations";
import {
  approveAllPhotos,
  approvePhotos,
  deletePhotos,
  getAlbum,
  getAlbumPhotos,
  getAlbums,
  getPhotoDownload,
  removeCouplePhoto,
} from "@/modules/photos/photos";
import type { Photo } from "@/modules/photos/types";
import {
  cancelUploads,
  completeUploads,
  getUploadPage,
  requestUploads,
  type Uploader,
} from "@/modules/photos/uploads";
import { getPublicWebsite, publishWebsite } from "@/modules/weddings/website";
import { createWedding } from "@/modules/weddings/weddings";
import { createTestDatabase } from "./support/database";
import { fakeStorage, jpeg } from "./support/storage";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const database = createTestDatabase();
const storage = fakeStorage();
const collection = (name: string) => database.db.collection(name);
const HOUR = 60 * 60_000;

beforeEach(async () => {
  await Promise.all(
    ["weddings", "memberships", "events", "invitations", "photos", "rateLimits"].map(
      (name) => collection(name).deleteMany({}),
    ),
  );
});

const guest = (device: string | null = "phone"): Uploader => ({ userId: null, device });
const file = (changes: Record<string, unknown> = {}) => ({
  contentType: "image/jpeg",
  sizeBytes: 900,
  thumbnailSizeBytes: 100,
  width: 800,
  height: 600,
  ...changes,
});
const PHOTO = jpeg(800, 600, 900);
const SMALL = jpeg(80, 60, 100);

async function wedding() {
  const user = new ObjectId();
  const { weddingId } = await createWedding(user, {
    weddingId: new ObjectId().toHexString(),
    creatorIs: "bride",
    brideName: "Tanya",
    groomName: "Vikram",
    weddingDate: null,
    city: "Jaipur",
  });
  const id = new ObjectId(weddingId);
  const addEvent = async (name: string) =>
    (
      await createEvent(user, id, {
        eventId: new ObjectId().toHexString(),
        type: "custom",
        name,
        day: indianToday(new Date(Date.now() + 98 * 24 * HOUR)),
        startTime: null,
        endTime: null,
        venue: null,
        mapUrl: null,
        notes: null,
      })
    ).eventId;
  const [haldi, sangeet] = [await addEvent("Haldi"), await addEvent("Sangeet")];
  const tokenOf = async (eventId: string) =>
    (await getUploadLinks(user, id)).get(eventId)!.split("/").pop()!;
  const team = { userId: user, device: null };
  const used = async () =>
    (await collection("weddings").findOne({ _id: id }))!.storageUsedBytes as number;
  return { user, id, weddingId, haldi, sangeet, tokenOf, team, used };
}

type Place = Record<string, unknown>;

async function start(place: Place, who: Uploader, files = [file()]) {
  return (await requestUploads({ ...place, files }, who)).uploads;
}
const finish = async (place: Place, who: Uploader, photoIds: string[]) =>
  (await completeUploads({ ...place, photoIds }, who)).results.map(
    ({ status }) => status,
  );

/** One whole upload, as a browser does it. */
async function upload(place: Place, who: Uploader, photo = PHOTO) {
  const [ticket] = await start(place, who, [file({ sizeBytes: photo.length })]);
  storage.put(ticket!.photoUrl, photo);
  storage.put(ticket!.thumbnailUrl, SMALL);
  expect(await finish(place, who, [ticket!.photoId])).toEqual(["saved"]);
  return ticket!.photoId;
}

const ids = ({ photos }: { photos: Photo[] }) => photos.map(({ id }) => id);

describe("links to photos", () => {
  const link = (url: string) => new URL(url).searchParams;

  it("end by themselves and hold no secret", () => {
    const url = viewLink("weddings/a b/ü.jpg");
    expect(new URL(url).pathname).toBe("/photos-test/weddings/a%20b/%C3%BC.jpg");
    expect(link(url).get("X-Amz-Expires")).toBe("3600");
    expect(url).not.toContain("c".repeat(64));
  });

  it("stay the same for a quarter of an hour, so photos aren’t loaded again", () => {
    const start = Date.parse("2030-02-14T10:00:00Z");
    expect(viewLink("x", start)).toBe(viewLink("x", start + 14 * 60_000));
    expect(viewLink("x", start)).not.toBe(viewLink("x", start + 15 * 60_000));
  });

  it("take only a JPEG of the promised size", () => {
    const signed = (size: number) => link(uploadLink("x", size));
    expect(signed(10).get("X-Amz-SignedHeaders")).toBe(
      "content-length;content-type;host",
    );
    expect(signed(10).get("X-Amz-Signature")).not.toBe(signed(11).get("X-Amz-Signature"));
  });

  it("save under a plain name", () => {
    expect(link(downloadLink("x", "photo.jpg")).get("response-content-disposition")).toBe(
      'attachment; filename="photo.jpg"',
    );
  });
});

describe("reading a JPEG", () => {
  it("finds the size", () => {
    expect(readJpegSize(jpeg(800, 600))).toEqual({ width: 800, height: 600 });
  });

  it.each([
    ["nothing", new Uint8Array(0)],
    ["a web page", new TextEncoder().encode("<html><script>alert(1)</script></html>")],
    ["a cut-off photo", jpeg(800, 600).slice(0, 150)],
    ["a photo without a size", jpeg(0, 600)],
    ["only the start and end", new Uint8Array([0xff, 0xd8, 0, 0, 0, 0xff, 0xd9])],
  ])("refuses %s", (_, bytes) => {
    expect(readJpegSize(bytes)).toBeNull();
  });
});

describe("the team’s uploads", () => {
  it("go straight into the album, at an address no upload link reaches", async () => {
    const { user, id, weddingId, haldi, sangeet, team, used } = await wedding();
    const photoId = await upload({ weddingId, eventId: haldi }, team);
    const album = await getAlbum(user, id, new ObjectId(haldi), "approved");
    expect(album).toMatchObject({ name: "Haldi", count: 1, waiting: 0 });
    expect(album.first.photos).toEqual([
      {
        id: photoId,
        url: expect.stringContaining(`/weddings/${weddingId}/${photoId}.jpg?`),
        thumbnailUrl: expect.stringContaining(`${photoId}-small.jpg?`),
        width: 800,
        height: 600,
      },
    ]);
    expect([...storage.files.keys()].sort()).toEqual([
      `weddings/${weddingId}/${photoId}-small.jpg`,
      `weddings/${weddingId}/${photoId}.jpg`,
    ]);
    expect(await used()).toBe(1000);
    expect((await getAlbum(user, id, new ObjectId(sangeet), "approved")).count).toBe(0);
  });

  it("need a login, a place in the team, and an event of that wedding", async () => {
    const { weddingId, haldi, team, used } = await wedding();
    const other = await wedding();
    const place = { weddingId, eventId: haldi };
    await expect(start(place, guest())).rejects.toMatchObject({ code: "NOT_LOGGED_IN" });
    await expect(start(place, other.team)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(start({ weddingId, eventId: other.haldi }, team)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(await used()).toBe(0);
  });

  it.each([
    ["a video", { contentType: "video/mp4" }],
    ["a picture that isn’t a JPEG", { contentType: "image/svg+xml" }],
    ["a file that is too large", { sizeBytes: 50_000_000 }],
    ["an empty file", { sizeBytes: 0 }],
    ["huge sides", { width: 90_000 }],
  ])("refuse %s", async (_, changes) => {
    const { weddingId, haldi, team } = await wedding();
    await expect(
      start({ weddingId, eventId: haldi }, team, [file(changes)]),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it.each([
    ["something else than a photo", new TextEncoder().encode("x".repeat(900))],
    ["another size than promised", jpeg(800, 600, 901)],
    ["sides that were not true", jpeg(9000, 600, 900)],
  ])("delete a file with %s, and give the space back", async (_, bytes) => {
    const { user, id, weddingId, haldi, team, used } = await wedding();
    const place = { weddingId, eventId: haldi };
    const [ticket] = await start(place, team);
    storage.put(ticket!.photoUrl, bytes);
    storage.put(ticket!.thumbnailUrl, SMALL);
    expect(await finish(place, team, [ticket!.photoId])).toEqual(["refused"]);
    expect(storage.files.size).toBe(0);
    expect(await used()).toBe(0);
    expect((await getAlbum(user, id, new ObjectId(haldi), "approved")).count).toBe(0);
  });

  it("can be finished twice, also at the same moment", async () => {
    const { user, id, weddingId, haldi, team, used } = await wedding();
    const place = { weddingId, eventId: haldi };
    const [ticket] = await start(place, team);
    storage.put(ticket!.photoUrl, PHOTO);
    storage.put(ticket!.thumbnailUrl, SMALL);
    const both = await Promise.all([
      finish(place, team, [ticket!.photoId]),
      finish(place, team, [ticket!.photoId]),
    ]);
    expect(both.flat()).toEqual(["saved", "saved"]);
    expect(await finish(place, team, [ticket!.photoId])).toEqual(["saved"]);
    expect((await getAlbum(user, id, new ObjectId(haldi), "approved")).count).toBe(1);
    expect(storage.files.size).toBe(2);
    expect(await used()).toBe(1000);
  });

  it("can be tried again when the storage didn’t answer", async () => {
    const { weddingId, haldi, team } = await wedding();
    const place = { weddingId, eventId: haldi };
    const [ticket] = await start(place, team);
    storage.put(ticket!.photoUrl, PHOTO);
    storage.put(ticket!.thumbnailUrl, SMALL);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    storage.isDown = true;
    expect(await finish(place, team, [ticket!.photoId])).toEqual(["retry"]);
    expect(JSON.stringify(log.mock.calls)).not.toContain("X-Amz");
    log.mockRestore();
    storage.isDown = false;
    expect(await finish(place, team, [ticket!.photoId])).toEqual(["saved"]);
  });

  it("can’t be finished by someone else", async () => {
    const { weddingId, haldi, sangeet, tokenOf, team } = await wedding();
    const [ticket] = await start({ weddingId, eventId: haldi }, team);
    storage.put(ticket!.photoUrl, PHOTO);
    storage.put(ticket!.thumbnailUrl, SMALL);
    const done = [ticket!.photoId];
    const code = { uploadToken: await tokenOf(haldi) };
    expect(await finish(code, guest(), done)).toEqual(["refused"]);
    expect(await finish({ weddingId, eventId: sangeet }, team, done)).toEqual([
      "refused",
    ]);
    expect(await finish({ weddingId, eventId: haldi }, team, done)).toEqual(["saved"]);
  });
});

describe("storage", () => {
  const limit = (id: ObjectId, bytes: number) =>
    collection("weddings").updateOne({ _id: id }, { $set: { storageLimitBytes: bytes } });

  it("never goes over the limit, even with photos sent at once", async () => {
    const { id, weddingId, haldi, team, used } = await wedding();
    await limit(id, 3500);
    const tries = await Promise.allSettled(
      Array.from({ length: 6 }, () => start({ weddingId, eventId: haldi }, team)),
    );
    expect(tries.filter(({ status }) => status === "fulfilled")).toHaveLength(3);
    expect(await used()).toBe(3000);
  });

  it("explains a full album to the team and to guests", async () => {
    const { id, weddingId, haldi, tokenOf, team } = await wedding();
    await limit(id, 999);
    const uploadToken = await tokenOf(haldi);
    await expect(start({ weddingId, eventId: haldi }, team)).rejects.toMatchObject({
      code: "STORAGE_FULL",
      message: "Your storage is full. Delete some photos to add more.",
    });
    await expect(start({ uploadToken }, guest())).rejects.toMatchObject({
      code: "STORAGE_FULL",
      message: "This album can’t take more photos right now. Please tell the family.",
    });
    expect((await getUploadPage(uploadToken))?.isFull).toBe(true);
  });

  it("comes back from uploads that were never finished", async () => {
    const { id, weddingId, haldi, team, used } = await wedding();
    const place = { weddingId, eventId: haldi };
    const [old] = await start(place, team);
    storage.put(old!.photoUrl, PHOTO);
    storage.put(old!.thumbnailUrl, SMALL);
    await collection("photos").updateOne(
      { weddingId: id },
      { $set: { createdAt: new Date(Date.now() - HOUR - 1000) } },
    );
    await start(place, team);
    expect(await used()).toBe(1000);
    expect(storage.files.size).toBe(0);
    expect(await finish(place, team, [old!.photoId])).toEqual(["refused"]);
  });

  it("comes back once when photos are deleted, and waits for files that remain", async () => {
    const { user, id, weddingId, haldi, team, used } = await wedding();
    const place = { weddingId, eventId: haldi };
    const photoIds = [await upload(place, team), await upload(place, team)];
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    storage.isDown = true;
    expect(await deletePhotos(user, id, { photoIds: [photoIds[0]] })).toEqual({
      count: 1,
    });
    log.mockRestore();
    // Gone for everyone, but the file is still there and still uses space.
    expect((await getAlbum(user, id, new ObjectId(haldi), "approved")).count).toBe(1);
    expect(await used()).toBe(2000);
    storage.isDown = false;
    await Promise.all([
      deletePhotos(user, id, { photoIds }),
      deletePhotos(user, id, { photoIds }),
    ]);
    expect(await used()).toBe(0);
    expect(storage.files.size).toBe(0);
    expect(await collection("photos").countDocuments()).toBe(0);
  });
});

describe("guests with a QR code", () => {
  it("see only the couple’s names and the event’s name", async () => {
    const { haldi, tokenOf } = await wedding();
    expect(await getUploadPage(await tokenOf(haldi))).toEqual({
      brideName: "Tanya",
      groomName: "Vikram",
      eventName: "Haldi",
      isFull: false,
    });
  });

  it.each([[null], ["short"], [{ $ne: null }], ["A".repeat(43)]])(
    "get nothing with the code %j",
    async (token) => {
      await wedding();
      expect(await getUploadPage(token)).toBeNull();
      await expect(start({ uploadToken: token }, guest())).rejects.toMatchObject({
        code: expect.stringMatching(/LINK_EXPIRED|INVALID_INPUT/),
      });
    },
  );

  it("add photos that wait for the team, also when a team member is logged in", async () => {
    const { user, id, haldi, tokenOf, team } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    await upload(place, guest());
    await upload(place, team);
    expect(await getAlbum(user, id, new ObjectId(haldi), "pending")).toMatchObject({
      count: 0,
      waiting: 2,
    });
  });

  it("can add up to 100 photos a day from one phone, all or none of a group", async () => {
    const { haldi, tokenOf } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    const group = (length: number) => Array.from({ length }, () => file());
    for (let i = 0; i < 9; i++) await start(place, guest(), group(10));
    await start(place, guest(), group(5));
    await expect(start(place, guest(), group(6))).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    await start(place, guest(), group(5));
    await expect(start(place, guest())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    await start(place, guest("another phone"));
  });

  it("can’t use a code that was replaced", async () => {
    const { user, id, haldi, tokenOf } = await wedding();
    const uploadToken = await tokenOf(haldi);
    const [ticket] = await start({ uploadToken }, guest());
    const link = `http://localhost:3000/u/${uploadToken}`;
    await replaceEventQr(user, id, new ObjectId(haldi), { link });
    expect(await getUploadPage(uploadToken)).toBeNull();
    await expect(start({ uploadToken }, guest())).rejects.toMatchObject({
      code: "LINK_EXPIRED",
    });
    await expect(
      finish({ uploadToken }, guest(), [ticket!.photoId]),
    ).rejects.toMatchObject({ code: "LINK_EXPIRED" });
    // Someone else still looks at the old code, and must not end the new one.
    const newer = await tokenOf(haldi);
    await expect(
      replaceEventQr(user, id, new ObjectId(haldi), { link }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await tokenOf(haldi)).toBe(newer);
  });
});

describe("approving", () => {
  it("counts what waits, and shows only approved photos on a cover", async () => {
    const { user, id, haldi, sangeet, tokenOf, weddingId, team } = await wedding();
    const waiting = await upload({ uploadToken: await tokenOf(haldi) }, guest());
    const mine = await upload({ weddingId, eventId: sangeet }, team);
    const { albums, storage: space } = await getAlbums(user, id);
    expect(albums).toMatchObject([
      { name: "Haldi", count: 0, waiting: 1, cover: null },
      { name: "Sangeet", count: 1, waiting: 0, cover: { id: mine } },
    ]);
    expect(space).toEqual({ usedBytes: 2000, limitBytes: 2 * 1024 ** 3 });
    expect(await approvePhotos(user, id, { photoIds: [waiting, mine] })).toEqual({
      count: 1,
    });
    expect((await getAlbums(user, id)).albums[0]).toMatchObject({
      count: 1,
      waiting: 0,
      cover: { id: waiting },
    });
  });

  it("everything leaves out photos that came after the page was opened", async () => {
    const { user, id, haldi, sangeet, tokenOf } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    await upload(place, guest());
    await upload({ uploadToken: await tokenOf(sangeet) }, guest());
    const seenAt = new Date().toISOString();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const later = await upload(place, guest());
    expect(await approveAllPhotos(user, id, { eventId: haldi, seenAt })).toEqual({
      count: 1,
    });
    const left = await getAlbum(user, id, new ObjectId(haldi), "pending");
    expect(ids(left.first)).toEqual([later]);
    expect((await getAlbum(user, id, new ObjectId(sangeet), "pending")).waiting).toBe(1);
  });

  it("and everything else is closed to other weddings", async () => {
    const { user, id, haldi, tokenOf } = await wedding();
    const other = await wedding();
    const photoId = await upload({ uploadToken: await tokenOf(haldi) }, guest());
    const photoIds = [photoId];
    // With their own wedding, another wedding's photo doesn't exist.
    expect(await approvePhotos(other.user, other.id, { photoIds })).toEqual({ count: 0 });
    expect(await deletePhotos(other.user, other.id, { photoIds })).toEqual({ count: 0 });
    const range = { eventId: haldi, part: "pending", after: null, take: 10 };
    expect(ids(await getAlbumPhotos(other.user, other.id, range))).toEqual([]);
    const seenAt = new Date().toISOString();
    const tries = await Promise.allSettled([
      getPhotoDownload(other.user, other.id, photoId),
      getAlbums(other.user, id),
      getAlbum(other.user, id, new ObjectId(haldi), "pending"),
      getAlbumPhotos(other.user, id, range),
      getUploadLinks(other.user, id),
      approvePhotos(other.user, id, { photoIds }),
      approveAllPhotos(other.user, id, { eventId: haldi, seenAt }),
      deletePhotos(other.user, id, { photoIds }),
      removeCouplePhoto(other.user, id),
      replaceEventQr(other.user, id, new ObjectId(haldi), { link: "x" }),
    ]);
    for (const one of tries) {
      expect(one).toMatchObject({ status: "rejected", reason: { code: "NOT_FOUND" } });
    }
    expect((await getAlbum(user, id, new ObjectId(haldi), "pending")).waiting).toBe(1);
  });
});

describe("families", () => {
  async function invited() {
    const w = await wedding();
    const family = await createInvitation(w.user, w.id, {
      invitationId: new ObjectId().toHexString(),
      familyName: "Nair family",
      phone: "98765 43210",
      eventIds: [w.haldi],
    });
    return { ...w, family, token: new URL(family.link).pathname.split("/").pop()! };
  }

  it("see approved photos from their own events only", async () => {
    const { token, weddingId, haldi, sangeet, tokenOf, team } = await invited();
    expect((await getFamilyPage(token))?.albums).toEqual([]);
    const shown = await upload({ weddingId, eventId: haldi }, team);
    const secret = await upload({ weddingId, eventId: sangeet }, team);
    const waiting = await upload({ uploadToken: await tokenOf(haldi) }, guest());

    const albums = (await getFamilyPage(token))!.albums;
    expect(albums).toMatchObject([{ eventId: haldi, name: "Haldi", total: 1 }]);
    expect(ids(albums[0]!)).toEqual([shown]);
    const range = { after: null, take: 12 };
    expect(ids(await getFamilyPhotos(token, { eventId: haldi, ...range }))).toEqual([
      shown,
    ]);
    await expect(
      getFamilyPhotos(token, { eventId: sangeet, ...range }),
    ).rejects.toMatchObject({ code: expect.any(String) });

    expect(await getFamilyPhotoDownload(token, shown)).toContain(`${shown}.jpg?`);
    for (const hidden of [secret, waiting, new ObjectId().toHexString()]) {
      await expect(getFamilyPhotoDownload(token, hidden)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    }
  });

  it("load older photos in order, without gaps", async () => {
    const { token, weddingId, haldi, team } = await invited();
    const all: string[] = [];
    for (let i = 0; i < 5; i++) {
      all.unshift(await upload({ weddingId, eventId: haldi }, team));
    }
    const first = await getFamilyPhotos(token, { eventId: haldi, after: null, take: 2 });
    const next = await getFamilyPhotos(token, {
      eventId: haldi,
      after: first.photos.at(-1)!.id,
      take: 10,
    });
    expect([...ids(first), ...ids(next)]).toEqual(all);
    expect(first.total).toBe(5);
  });

  it("see nothing after their invitation is deleted", async () => {
    const { user, id, family, token, weddingId, haldi, team } = await invited();
    const photoId = await upload({ weddingId, eventId: haldi }, team);
    await deleteInvitation(user, id, new ObjectId(family.id));
    await expect(getFamilyPhotoDownload(token, photoId)).rejects.toThrow();
    await expect(
      getFamilyPhotos(token, { eventId: haldi, after: null, take: 1 }),
    ).rejects.toThrow();
  });
});

describe("the couple photo", () => {
  it("shows on the website, and replacing it deletes the old one", async () => {
    const { user, id, weddingId, team, used } = await wedding();
    const place = { weddingId, purpose: "couple" };
    const first = await upload(place, team);
    const second = await upload(place, team);
    expect([...storage.files.keys()].every((key) => key.includes(second))).toBe(true);
    expect(await used()).toBe(1000);
    const opened = {
      theme: "green-gold",
      storyTitle: null,
      story: null,
      youtubeUrl: null,
      slug: "tanya-vikram",
    };
    await publishWebsite(user, id, { opened });
    const url = async () => (await getPublicWebsite("tanya-vikram"))!.couplePhotoUrl;
    expect(await url()).toContain(`${second}.jpg?`);
    // It is in no album, so the album can't change or delete it.
    const photoIds = [first, second];
    expect(await deletePhotos(user, id, { photoIds })).toEqual({ count: 0 });
    expect((await getAlbums(user, id)).albums.every(({ count }) => count === 0)).toBe(
      true,
    );

    await removeCouplePhoto(user, id);
    expect(await url()).toBeNull();
    expect(storage.files.size).toBe(0);
    expect(await used()).toBe(0);
  });

  it("can’t come from a guest", async () => {
    const { weddingId } = await wedding();
    await expect(start({ weddingId, purpose: "couple" }, guest())).rejects.toMatchObject({
      code: "NOT_LOGGED_IN",
    });
  });
});

describe("an event with photos", () => {
  it("can’t be deleted until its photos are", async () => {
    const { user, id, haldi, tokenOf } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    const event = new ObjectId(haldi);
    const remove = () => deleteEvent(user, id, event, { seenReplies: 0 });
    const photoId = await upload(place, guest());
    await expect(remove()).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining("still has 1 photo."),
    });
    await deletePhotos(user, id, { photoIds: [photoId] });
    await remove();
    expect((await getAlbums(user, id)).albums.map(({ name }) => name)).toEqual([
      "Sangeet",
    ]);
  });
});

describe("an upload that broke off", () => {
  it("doesn’t count towards a guest’s 100 photos, however often it is tried", async () => {
    const { haldi, tokenOf, used } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    const cancel = async (photoIds: string[]) =>
      (await cancelUploads({ ...place, photoIds }, guest())).results[0]!.status;
    const group = (length: number) => Array.from({ length }, () => file());
    for (let i = 0; i < 9; i++) await start(place, guest(), group(10));
    await start(place, guest(), group(9));
    for (let i = 0; i < 5; i++) {
      const [ticket] = await start(place, guest());
      expect(await cancel([ticket!.photoId])).toBe("cancelled");
    }
    expect(await used()).toBe(99_000);
    await upload(place, guest());
    await expect(start(place, guest())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });

  it("stops counting by itself after 20 minutes", async () => {
    const { user, id, haldi, tokenOf, used } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    for (let i = 0; i < 10; i++) {
      await start(
        place,
        guest(),
        Array.from({ length: 10 }, () => file()),
      );
    }
    await collection("photos").updateMany(
      {},
      { $set: { createdAt: new Date(Date.now() - 21 * 60_000) } },
    );
    // Opening the Photos page is enough to get the space back.
    for (let i = 0; i < 5; i++) await getAlbums(user, id);
    expect((await getAlbums(user, id)).storage.usedBytes).toBe(0);
    await upload(place, guest());
    expect(await used()).toBe(1000);
  });

  it("is kept when the photo did arrive, and only the answer got lost", async () => {
    const { user, id, haldi, tokenOf } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    const photoId = await upload(place, guest());
    expect(await cancelUploads({ ...place, photoIds: [photoId] }, guest())).toEqual({
      results: [{ photoId, status: "saved" }],
    });
    expect((await getAlbum(user, id, new ObjectId(haldi), "pending")).waiting).toBe(1);
  });

  it("can’t be ended from another event or wedding", async () => {
    const { weddingId, haldi, sangeet, tokenOf, team, used } = await wedding();
    const other = await wedding();
    const [ticket] = await start({ weddingId, eventId: haldi }, team);
    const photoIds = [ticket!.photoId];
    await cancelUploads({ uploadToken: await tokenOf(haldi), photoIds }, guest());
    await cancelUploads({ uploadToken: await tokenOf(sangeet), photoIds }, guest());
    await cancelUploads(
      { weddingId: other.weddingId, eventId: other.haldi, photoIds },
      other.team,
    );
    expect(await used()).toBe(1000);
  });

  it("doesn’t stop the team from deleting the event, and can’t be finished then", async () => {
    const { user, id, haldi, tokenOf, used } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    const [ticket] = await start(place, guest());
    storage.put(ticket!.photoUrl, PHOTO);
    storage.put(ticket!.thumbnailUrl, SMALL);
    await deleteEvent(user, id, new ObjectId(haldi), { seenReplies: 0 });
    await expect(finish(place, guest(), [ticket!.photoId])).rejects.toMatchObject({
      code: "LINK_EXPIRED",
    });
    await getAlbums(user, id);
    expect(await used()).toBe(0);
    expect(storage.files.size).toBe(0);
  });

  it("can’t be tried without end", async () => {
    const { haldi, tokenOf } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    await collection("rateLimits").insertOne({
      key: "qr-device:phone",
      count: 1000,
      expiresAt: new Date(Date.now() + HOUR),
    });
    await expect(start(place, guest())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });

  it("can’t pass the limit with photos sent at the same moment", async () => {
    const { haldi, tokenOf } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    const group = (length: number) => Array.from({ length }, () => file());
    for (let i = 0; i < 9; i++) await start(place, guest(), group(10));
    await start(place, guest(), group(8));
    const tries = await Promise.allSettled(
      Array.from({ length: 5 }, () => start(place, guest())),
    );
    expect(tries.filter(({ status }) => status === "fulfilled")).toHaveLength(2);
  });
});

describe("a photo that arrived but couldn’t be saved", () => {
  const sent = async (place: Place) => {
    const [ticket] = await start(place, guest());
    storage.put(ticket!.photoUrl, PHOTO);
    storage.put(ticket!.thumbnailUrl, SMALL);
    return ticket!.photoId;
  };

  it("leaves no copy behind when one of its files fails", async () => {
    const { haldi, tokenOf, used } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    const photoId = await sent(place);
    storage.broken = /^weddings\/.*-small/;
    expect(await finish(place, guest(), [photoId])).toEqual(["retry"]);
    expect([...storage.files.keys()].some((key) => key.startsWith("weddings/"))).toBe(
      true,
    );
    storage.broken = null;
    await cancelUploads({ ...place, photoIds: [photoId] }, guest());
    expect(storage.files.size).toBe(0);
    expect(await used()).toBe(0);
  });

  it("can still be finished by asking again", async () => {
    const { haldi, tokenOf } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    const photoId = await sent(place);
    storage.broken = /^weddings\//;
    expect(await finish(place, guest(), [photoId])).toEqual(["retry"]);
    storage.broken = null;
    expect(await finish(place, guest(), [photoId])).toEqual(["saved"]);
    expect([...storage.files.keys()].every((key) => key.startsWith("weddings/"))).toBe(
      true,
    );
  });

  it("leaves no copy behind when it was ended at the same moment", async () => {
    const { haldi, tokenOf, used } = await wedding();
    const place = { uploadToken: await tokenOf(haldi) };
    for (let i = 0; i < 5; i++) {
      const photoId = await sent(place);
      const [[status], { results }] = await Promise.all([
        finish(place, guest(), [photoId]),
        cancelUploads({ ...place, photoIds: [photoId] }, guest()),
      ]);
      const isSaved = results[0]!.status === "saved";
      if (isSaved) expect(status).toBe("saved");
      const inAlbum = await collection("photos").countDocuments({ status: "pending" });
      expect(storage.files.size).toBe(inAlbum * 2);
      expect(await used()).toBe(inAlbum * 1000);
    }
  });
});

describe("the page that a QR code opens", () => {
  it("isn’t full because of uploads that broke off", async () => {
    const { id, haldi, tokenOf } = await wedding();
    const uploadToken = await tokenOf(haldi);
    await collection("weddings").updateOne(
      { _id: id },
      { $set: { storageLimitBytes: 500_500 } },
    );
    await start({ uploadToken }, guest());
    expect((await getUploadPage(uploadToken))?.isFull).toBe(true); // still on its way
    await collection("photos").updateMany(
      {},
      { $set: { createdAt: new Date(Date.now() - HOUR) } },
    );
    expect((await getUploadPage(uploadToken))?.isFull).toBe(false);
  });
});

describe("a refreshed list", () => {
  const photo = (id: string) =>
    ({ id, url: "", thumbnailUrl: "", width: 1, height: 1 }) satisfies Photo;
  const list = (...all: string[]) => all.map(photo);

  it("keeps older photos that were loaded, and drops deleted ones", () => {
    const merged = mergeNewest(list("7", "6", "5", "4", "3"), {
      photos: list("8", "7", "5"),
      total: 6,
    });
    expect(ids({ photos: merged })).toEqual(["8", "7", "5", "4", "3"]);
  });

  it("closes the gaps, however many photos are new", async () => {
    // Newest first. 25 came in front, and number 103 was approved late.
    const album = Array.from({ length: 30 }, (_, at) => String(130 - at));
    const load = vi.fn(
      async ({ after, take }: { after: string | null; take: number }) => {
        const rest = album.filter((id) => !after || id < after);
        return {
          ok: true as const,
          data: { photos: list(...rest.slice(0, take)), total: album.length },
        };
      },
    );
    const loaded = await loadBackTo("102", load, 12);
    expect(loaded.ok && ids(loaded.data)).toEqual(album);
    expect(load).toHaveBeenCalledTimes(3);
    const short = await loadBackTo("120", load, 12);
    expect(short.ok && ids(short.data)).toEqual(album.slice(0, 12));
  });

  it("isn’t half loaded when the server can’t be reached", async () => {
    const error = { code: "SERVER_ERROR" as const, message: "no" };
    const load = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, data: { photos: list("9", "8"), total: 9 } })
      .mockResolvedValueOnce({ ok: false, error });
    expect(await loadBackTo("1", load, 2)).toEqual({ ok: false, error });
  });

  it("is the new list when that one is complete", () => {
    const photos = list("8", "7");
    expect(mergeNewest(list("5", "4"), { photos, total: 2 })).toEqual(photos);
  });
});
