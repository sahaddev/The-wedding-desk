import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { indianToday } from "@/lib/dates";
import { phoneMatches } from "@/lib/phone";
import { whatsAppLink } from "@/lib/whatsapp";
import { createEvent, deleteEvent, updateEvent } from "@/modules/events/events";
import { hasStarted } from "@/modules/events/times";
import { getFamilyPage, submitRsvp as submit } from "@/modules/invitations/family";
import {
  countEventReplies,
  createInvitation,
  deleteInvitation,
  getInvitation,
  getInvitations,
  replaceInvitationLink,
  updateInvitation,
} from "@/modules/invitations/invitations";
import {
  countReplied,
  countReplies,
  describeReplies,
  summarize,
} from "@/modules/invitations/summary";
import type { Invitation, InvitedEvent, Reply } from "@/modules/invitations/types";
import { createWedding, getWedding, updateWedding } from "@/modules/weddings/weddings";
import { createTestDatabase } from "./support/database";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const database = createTestDatabase();
const invitations = () => database.db.collection("invitations");
const collections = ["events", "weddings", "memberships", "invitations", "rateLimits"];

const inDays = (days: number) => indianToday(new Date(Date.now() + days * 86_400_000));
const DAY = inDays(98);

beforeEach(async () => {
  await Promise.all(
    collections.map((name) => database.db.collection(name).deleteMany({})),
  );
});

/** A wedding with a manager, a Sangeet at 6 PM and a Reception without a time. */
async function team() {
  const { weddingId } = await createWedding(new ObjectId(), {
    weddingId: new ObjectId().toHexString(),
    creatorIs: "bride",
    brideName: "Ananya",
    groomName: "Kabir",
    weddingDate: inDays(100),
    city: "Kochi",
  });
  const user = new ObjectId();
  const wedding = new ObjectId(weddingId);
  await database.db
    .collection("memberships")
    .insertOne({ weddingId: wedding, userId: user, roles: ["manager"] });
  const addEvent = async (changes: Record<string, unknown> = {}) =>
    (await createEvent(user, wedding, { ...event(changes), type: "custom" })).eventId;
  const sangeet = await addEvent();
  const reception = await addEvent({
    name: "Reception",
    day: inDays(101),
    startTime: null,
    endTime: null,
  });
  const add = (changes: Record<string, unknown> = {}) =>
    createInvitation(user, wedding, form([sangeet], changes));
  const read = (family: Invitation) =>
    getInvitation(user, wedding, new ObjectId(family.id));
  const update = (
    family: Invitation,
    changes: Record<string, unknown>,
    opened = family,
  ) =>
    updateInvitation(user, wedding, new ObjectId(family.id), {
      ...details(family),
      opened: details(opened),
      seenReplies: opened.replies.map(({ eventId, status, headcount }) => ({
        eventId,
        status,
        headcount,
      })),
      ...changes,
    });
  return { user, wedding, addEvent, sangeet, reception, add, read, update };
}

const event = (changes: Record<string, unknown> = {}) => ({
  eventId: new ObjectId().toHexString(),
  name: "Sangeet",
  day: DAY,
  startTime: "18:00",
  endTime: "23:00",
  venue: "Rose Hall",
  mapUrl: "https://maps.app.goo.gl/AbC123",
  notes: "Pay the DJ in cash",
  ...changes,
});
const form = (eventIds: string[], changes: Record<string, unknown> = {}) => ({
  invitationId: new ObjectId().toHexString(),
  familyName: "Nair family",
  phone: "98765 43210",
  eventIds,
  ...changes,
});
const details = ({ familyName, phone, eventIds }: Invitation) => ({
  familyName,
  phone,
  eventIds,
});

const tokenOf = (family: Invitation) => new URL(family.link).pathname.split("/").pop()!;
const rsvp = (eventId: string, headcount = 4, changes: Record<string, unknown> = {}) => ({
  eventId,
  day: DAY,
  startTime: "18:00",
  answer: headcount === 0 ? { status: "not_coming" } : { status: "coming", headcount },
  ...changes,
});
/** Replies from a page that was opened just now, unless `input` says what it showed. */
async function submitRsvp(token: unknown, input: { eventId: string }, now?: Date) {
  const page = await getFamilyPage(token as string);
  const seenReply = page?.events.find(({ id }) => id === input.eventId)?.reply ?? null;
  await submit(token, { seenReply, ...input }, now);
}

/** A moment in India, where these weddings are. */
const at = (day: string, time: string) => new Date(`${day}T${time}:00+05:30`);

describe("adding families", () => {
  it("saves one invitation with a private link that can't be guessed", async () => {
    const { user, wedding, sangeet, add } = await team();
    const family = await add();
    expect(family).toMatchObject({
      familyName: "Nair family",
      phone: "98765 43210",
      eventIds: [sangeet],
      replies: [],
    });
    expect(family.link).toMatch(/^http:\/\/localhost:3000\/i\/[\w-]{43}$/);
    const other = await add({ familyName: "Menon family", phone: "98765 43211" });
    expect(other.link).not.toBe(family.link);
    const { invitations: all } = await getInvitations(user, wedding);
    expect(all.map(({ familyName }) => familyName)).toEqual([
      "Menon family",
      "Nair family",
    ]);
  });

  it("records when each event was added, and an email that nobody asked for yet", async () => {
    const { add, sangeet } = await team();
    await add();
    expect(await invitations().findOne()).toMatchObject({
      email: null,
      eventsAdded: [{ eventId: new ObjectId(sangeet), addedAt: expect.any(Date) }],
      invitationEmail: { status: "not_sent", sendNumber: 0 },
    });
  });

  it("adds one family when the same form arrives more than once", async () => {
    const { user, wedding, sangeet } = await team();
    const same = form([sangeet]);
    const results = await Promise.all(
      [1, 2, 3].map(() => createInvitation(user, wedding, same)),
    );
    expect(new Set(results.map(({ link }) => link)).size).toBe(1);
    await expect(
      createInvitation(user, wedding, { ...same, familyName: "Menon family" }),
    ).rejects.toMatchObject({ message: expect.stringContaining("already added") });
    expect(await invitations().countDocuments()).toBe(1);
  });

  it("refuses a number that is already saved, however it is written", async () => {
    const { add } = await team();
    await add();
    await expect(
      add({ familyName: "Nair", phone: "+91 98765-43210" }),
    ).rejects.toMatchObject({
      fields: { phone: "You already have this number saved as Nair family" },
    });
    // Two families can share a name.
    await add({ phone: "98765 43211" });
    expect(await invitations().countDocuments()).toBe(2);
  });

  it("cleans pasted marks, and keeps the joiners that Indian scripts need", async () => {
    const { add } = await team();
    const joined = "നായർ\u200D കുടുംബം";
    const family = await add({
      familyName: `\u202A ${joined}  \u200B family\u202C`,
      phone: "\u202A98765 43210\u202C",
    });
    expect(family).toMatchObject({
      familyName: `${joined} family`,
      phone: "98765 43210",
    });
  });

  it.each([
    [{ familyName: " \u200B " }, "familyName"],
    [{ familyName: "x".repeat(101) }, "familyName"],
    [{ phone: "9876" }, "phone"],
    [{ phone: "" }, "phone"],
    [{ eventIds: [] }, "eventIds"],
    [{ eventIds: undefined }, "eventIds"],
  ])("refuses %o", async (changes, field) => {
    const { add } = await team();
    await expect(add(changes)).rejects.toMatchObject({
      code: "INVALID_INPUT",
      fields: { [field]: expect.any(String) },
    });
  });

  it("refuses another wedding's event, and an ID that another wedding uses", async () => {
    const mine = await team();
    const other = await team();
    await expect(mine.add({ eventIds: [other.sangeet] })).rejects.toMatchObject({
      fields: { eventIds: expect.any(String) },
    });
    const theirs = await other.add();
    const before = await invitations().findOne();
    await expect(mine.add({ invitationId: theirs.id })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await invitations().findOne()).toEqual(before);
  });
});

describe("who can manage invitations", () => {
  it("keeps everyone outside the wedding out, also with another wedding of their own", async () => {
    const mine = await team();
    const other = await team();
    const family = await other.add();
    const id = new ObjectId(family.id);
    const { user, wedding } = mine;
    const opened = details(family);
    const missing = { code: "NOT_FOUND" };

    await expect(getInvitations(user, other.wedding)).rejects.toMatchObject(missing);
    await expect(
      createInvitation(user, other.wedding, form([other.sangeet])),
    ).rejects.toMatchObject(missing);
    await expect(getInvitation(user, wedding, id)).rejects.toMatchObject(missing);
    await expect(
      updateInvitation(user, wedding, id, {
        ...opened,
        familyName: "Mine",
        opened,
        seenReplies: [],
      }),
    ).rejects.toMatchObject(missing);
    await expect(
      replaceInvitationLink(user, wedding, id, { link: family.link }),
    ).rejects.toMatchObject(missing);
    await deleteInvitation(user, wedding, id);
    await expect(deleteInvitation(user, other.wedding, id)).rejects.toMatchObject(
      missing,
    );
    expect(await countEventReplies(user, wedding, new ObjectId(other.sangeet))).toEqual({
      families: 0,
      replies: 0,
    });
    expect(await other.read(family)).toEqual(family);
  });
});

describe("changing a family", () => {
  it("saves new details and removes the reply of an event that is taken away", async () => {
    const { add, read, update, sangeet, reception } = await team();
    const family = await add({ eventIds: [sangeet, reception] });
    const token = tokenOf(family);
    await submitRsvp(token, rsvp(sangeet));
    await submitRsvp(token, rsvp(reception, 2, { day: inDays(101), startTime: null }));
    const [added] = (await invitations().findOne())!.eventsAdded;
    await update(await read(family), { familyName: "Nair & sons", eventIds: [sangeet] });
    const saved = await read(family);
    expect(saved).toMatchObject({ familyName: "Nair & sons", link: family.link });
    expect(saved.replies).toMatchObject([{ eventId: sangeet, headcount: 4 }]);

    // Invited again, they have to answer again. The first event keeps its own date.
    await update(saved, { eventIds: [sangeet, reception] });
    expect((await read(family)).replies).toHaveLength(1);
    const record = (await invitations().findOne())!;
    expect(record.eventsAdded).toHaveLength(2);
    expect(record.eventsAdded).toContainEqual(added);
  });

  it("saves nothing over someone else's change", async () => {
    const { add, read, update } = await team();
    const family = await add();
    await update(family, { familyName: "Nair clan" });
    await expect(update(family, { phone: "98765 43211" })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await update(family, { familyName: "Nair clan" }); // the same form twice is fine
    expect(await read(family)).toMatchObject({
      familyName: "Nair clan",
      phone: "98765 43210",
    });
  });

  it("keeps a reply that arrived while the form was open", async () => {
    const { add, read, update, sangeet } = await team();
    const family = await add();
    await submitRsvp(tokenOf(family), rsvp(sangeet));
    await update(family, { familyName: "Nair clan" });
    expect((await read(family)).replies).toHaveLength(1);
  });

  it("doesn't delete a reply that the form never showed", async () => {
    const { add, read, update, sangeet, reception } = await team();
    const family = await add({ eventIds: [sangeet, reception] });
    await submitRsvp(tokenOf(family), rsvp(sangeet, 12));
    const refused = {
      code: "INVALID_INPUT",
      fields: { eventIds: expect.stringContaining("Sangeet (coming, 12 people)") },
    };
    await expect(update(family, { eventIds: [reception] })).rejects.toMatchObject(
      refused,
    );
    expect(await read(family)).toMatchObject({
      eventIds: [sangeet, reception],
      replies: [{ headcount: 12 }],
    });

    // One that changed since is new to the form too.
    const seen = await read(family);
    await submitRsvp(tokenOf(family), rsvp(sangeet, 0));
    await expect(update(seen, { eventIds: [reception] })).rejects.toMatchObject({
      fields: { eventIds: expect.stringContaining("Sangeet (not coming)") },
    });
    await update(await read(family), { eventIds: [reception] });
    expect((await read(family)).replies).toEqual([]);
  });

  it("never loses a reply that is sent at the same moment", async () => {
    const { add, read, update, sangeet, reception } = await team();
    for (let round = 0; round < 8; round++) {
      const family = await add({
        phone: `98765 4321${round}`,
        eventIds: [sangeet, reception],
      });
      const [saved, sent] = await Promise.allSettled([
        update(family, { eventIds: [reception] }),
        submitRsvp(tokenOf(family), rsvp(sangeet, 3)),
      ]);
      // Whoever is told that it worked must be right.
      const { eventIds, replies } = await read(family);
      expect(saved.status === "fulfilled").toBe(!eventIds.includes(sangeet));
      expect(sent.status === "fulfilled").toBe(replies.length === 1);
    }
  });

  it("refuses a number that someone else saves at the same moment", async () => {
    const { user, wedding, add, update } = await team();
    const results = await Promise.allSettled(
      ["98765 43210", "+91 98765 43210", "098765 43210", "9876543210"].map((phone) =>
        add({ phone }),
      ),
    );
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect((await getInvitations(user, wedding)).invitations).toHaveLength(1);

    const others = await Promise.all([
      add({ phone: "98765 43211" }),
      add({ phone: "98765 43212" }),
    ]);
    const changes = await Promise.allSettled(
      others.map((other) => update(other, { phone: "98765 43213" })),
    );
    expect(changes.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(changes.find(({ status }) => status === "rejected")).toMatchObject({
      reason: { fields: { phone: expect.stringContaining("already have this number") } },
    });
  });

  it("refuses another family's number", async () => {
    const { add, update } = await team();
    await add();
    const other = await add({ familyName: "Menon family", phone: "98765 43211" });
    await expect(update(other, { phone: "+919876543210" })).rejects.toMatchObject({
      fields: { phone: expect.stringContaining("Nair family") },
    });
  });
});

describe("the private link", () => {
  it("stops working at once when it is replaced, and replies stay", async () => {
    const { user, wedding, add, read, sangeet } = await team();
    const family = await add();
    const id = new ObjectId(family.id);
    await submitRsvp(tokenOf(family), rsvp(sangeet));
    await replaceInvitationLink(user, wedding, id, { link: family.link });

    expect(await getFamilyPage(tokenOf(family))).toBeNull();
    await expect(submitRsvp(tokenOf(family), rsvp(sangeet, 9))).rejects.toMatchObject({
      code: "LINK_EXPIRED",
    });
    const saved = await read(family);
    expect(saved.replies).toMatchObject([{ headcount: 4 }]);
    expect(await getFamilyPage(tokenOf(saved))).not.toBeNull();

    // Someone who still saw the old link can't throw away the new one by mistake.
    await expect(
      replaceInvitationLink(user, wedding, id, { link: family.link }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await read(family)).link).toBe(saved.link);
  });

  it("stops working when the family is deleted", async () => {
    const { user, wedding, add, sangeet } = await team();
    const family = await add();
    await deleteInvitation(user, wedding, new ObjectId(family.id));
    expect(await getFamilyPage(tokenOf(family))).toBeNull();
    await expect(submitRsvp(tokenOf(family), rsvp(sangeet))).rejects.toMatchObject({
      code: "LINK_EXPIRED",
    });
  });

  it.each(["", "abc", "x".repeat(43), { $ne: null }, null, undefined])(
    "opens nothing for %o",
    async (token) => {
      const { add, sangeet } = await team();
      await add();
      expect(await getFamilyPage(token as string)).toBeNull();
      await expect(submitRsvp(token, rsvp(sangeet))).rejects.toMatchObject({
        code: "LINK_EXPIRED",
      });
    },
  );
});

describe("the family's page", () => {
  it("shows their own events, and nothing that is private", async () => {
    const { add, sangeet, addEvent } = await team();
    await addEvent({ name: "Secret party" });
    const family = await add();
    await add({ familyName: "Menon family", phone: "98765 43211" });
    const page = await getFamilyPage(tokenOf(family));
    expect(page).toEqual({
      familyName: "Nair family",
      brideName: "Ananya",
      groomName: "Kabir",
      weddingDate: inDays(100),
      city: "Kochi",
      theme: "green-gold",
      daySpan: { startsAt: expect.any(Number), endsAt: expect.any(Number) },
      storyTitle: "Our story",
      story: null,
      livePath: "/w/ananya-kabir/live",
      couplePhotoUrl: null,
      albums: [],
      events: [
        {
          id: sangeet,
          name: "Sangeet",
          day: DAY,
          startTime: "18:00",
          endTime: "23:00",
          zone: null,
          venue: "Rose Hall",
          mapUrl: "https://maps.app.goo.gl/AbC123",
          schedule: [],
          reply: null,
          isClosed: false,
        },
      ],
    });
  });

  it("uses the clock where the wedding is", async () => {
    const { user, wedding, add } = await team();
    const opened = await getWedding(user, wedding);
    await updateWedding(user, wedding, {
      ...opened,
      timeZone: "America/New_York",
      opened,
    });
    const token = tokenOf(await add());
    // 6 PM in India is still morning in New York.
    const page = await getFamilyPage(token, at(DAY, "18:30"));
    expect(page?.events[0]).toMatchObject({
      isClosed: false,
      zone: expect.stringMatching(/^E[SD]T$/),
    });
    const later = await getFamilyPage(token, at(inDays(99), "09:00"));
    expect(later?.events[0]?.isClosed).toBe(true);
  });
});

describe("replying", () => {
  it("saves a reply for each event, and a new one replaces the old one", async () => {
    const { add, read, sangeet } = await team();
    const family = await add();
    const token = tokenOf(family);
    await submitRsvp(token, rsvp(sangeet));
    await submitRsvp(token, rsvp(sangeet, 6));
    expect((await read(family)).replies).toEqual([
      { eventId: sangeet, status: "coming", headcount: 6, repliedOn: indianToday() },
    ]);
    await submitRsvp(token, rsvp(sangeet, 0));
    expect((await read(family)).replies).toMatchObject([
      { status: "not_coming", headcount: 0 },
    ]);
    expect((await getFamilyPage(token))?.events[0]?.reply).toEqual({
      status: "not_coming",
      headcount: 0,
    });
  });

  it("keeps one reply when several arrive together", async () => {
    const { add, read, sangeet } = await team();
    const family = await add();
    const results = await Promise.allSettled(
      [1, 2, 3, 4, 5].map((people) =>
        submitRsvp(tokenOf(family), rsvp(sangeet, people, { seenReply: null })),
      ),
    );
    // Only one is told that it was saved, and it is the one that was.
    const saved = results.flatMap(({ status }, at) => (status === "fulfilled" ? at : []));
    expect(saved).toHaveLength(1);
    expect((await read(family)).replies).toMatchObject([{ headcount: saved[0]! + 1 }]);
  });

  it("doesn't replace a reply that the page never showed", async () => {
    const { add, read, sangeet } = await team();
    const family = await add();
    const token = tokenOf(family);
    const unseen = { seenReply: null };
    await submitRsvp(token, rsvp(sangeet, 4));
    await submitRsvp(token, rsvp(sangeet, 4, unseen)); // the same answer is fine
    await expect(submitRsvp(token, rsvp(sangeet, 0, unseen))).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining("just changed"),
    });
    expect((await read(family)).replies).toMatchObject([{ headcount: 4 }]);
    const seenReply = { status: "coming", headcount: 4 };
    await submitRsvp(token, rsvp(sangeet, 0, { seenReply }));
    expect((await read(family)).replies).toMatchObject([{ status: "not_coming" }]);
  });

  it("answers NOT_FOUND for an event they aren't invited to", async () => {
    const { add, reception } = await team();
    const other = await team();
    const token = tokenOf(await add());
    for (const eventId of [reception, other.sangeet, new ObjectId().toHexString()]) {
      await expect(submitRsvp(token, rsvp(eventId))).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    }
  });

  it.each([
    { status: "coming", headcount: 0 },
    { status: "coming", headcount: -1 },
    { status: "coming", headcount: 1.5 },
    { status: "coming", headcount: 501 },
    { status: "coming", headcount: "4" },
    { status: "coming" },
    { status: "maybe", headcount: 1 },
    {},
    undefined,
  ])("refuses the answer %o", async (answer) => {
    const { add, read, sangeet } = await team();
    const family = await add();
    await expect(
      submitRsvp(tokenOf(family), rsvp(sangeet, 1, { answer })),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect((await read(family)).replies).toEqual([]);
  });

  it("has no small limit on people", async () => {
    const { add, read, sangeet } = await team();
    const family = await add();
    await submitRsvp(tokenOf(family), rsvp(sangeet, 500));
    expect((await read(family)).replies).toMatchObject([{ headcount: 500 }]);
  });

  it("closes at the minute the event starts", async () => {
    const { add, read, sangeet } = await team();
    const family = await add();
    const token = tokenOf(family);
    await submitRsvp(token, rsvp(sangeet, 2), at(DAY, "17:59"));
    await expect(
      submitRsvp(token, rsvp(sangeet, 3), at(DAY, "18:00")),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining("closed"),
    });
    expect((await read(family)).replies).toMatchObject([{ headcount: 2 }]);
  });

  it("stays open all day without a start time, and without a day at all", () => {
    const day = "2027-02-14";
    expect(hasStarted({ day, startTime: null }, "2027-02-14T23:59")).toBe(false);
    expect(hasStarted({ day, startTime: null }, "2027-02-15T00:00")).toBe(true);
    expect(hasStarted({ day: null, startTime: null }, "2030-01-01T00:00")).toBe(false);
  });

  it("asks again when the event was moved, and keeps the earlier reply", async () => {
    const { user, wedding, add, read, sangeet } = await team();
    const family = await add();
    const token = tokenOf(family);
    await submitRsvp(token, rsvp(sangeet));
    const opened = event();
    await updateEvent(user, wedding, new ObjectId(sangeet), {
      ...opened,
      startTime: "19:00",
      opened,
    });
    await expect(submitRsvp(token, rsvp(sangeet, 5))).rejects.toMatchObject({
      message: expect.stringContaining("has changed"),
    });
    expect((await read(family)).replies).toMatchObject([{ headcount: 4 }]);
    await submitRsvp(token, rsvp(sangeet, 5, { startTime: "19:00" }));
  });

  it("limits how often one family can try, without stopping another", async () => {
    const { add, sangeet } = await team();
    const token = tokenOf(await add());
    const other = tokenOf(await add({ phone: "98765 43211" }));
    for (let i = 0; i < 60; i++) await submitRsvp(token, rsvp(sangeet));
    await expect(submitRsvp(token, rsvp(sangeet))).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    await submitRsvp(other, rsvp(sangeet));
    const keys = await database.db.collection("rateLimits").distinct("key");
    expect(keys.join()).not.toContain(token);
  });
});

describe("deleting an event", () => {
  it("removes it and its replies from every invitation of that wedding", async () => {
    const { user, wedding, add, read, sangeet, reception } = await team();
    const family = await add({ eventIds: [sangeet, reception] });
    const only = await add({ familyName: "Menon family", phone: "98765 43211" });
    await submitRsvp(tokenOf(family), rsvp(sangeet));
    const id = new ObjectId(sangeet);
    expect(await countEventReplies(user, wedding, id)).toEqual({
      families: 2,
      replies: 1,
    });
    // The question said that no replies would be lost, but one has arrived since.
    const before = await read(family);
    await expect(
      deleteEvent(user, wedding, id, { seenReplies: 0 }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining("1 more reply has arrived"),
    });
    expect(await read(family)).toEqual(before);
    await deleteEvent(user, wedding, id, { seenReplies: 1 });
    expect(await read(family)).toMatchObject({ eventIds: [reception], replies: [] });
    // A family that is left without events keeps a page.
    expect(await getFamilyPage(tokenOf(only))).toMatchObject({ events: [] });
    const records = await invitations().find().toArray();
    expect(records.flatMap(({ eventsAdded }) => eventsAdded)).toHaveLength(1);
  });

  it("never takes a reply that is sent at the same moment", async () => {
    const { user, wedding, add, addEvent, read } = await team();
    for (let round = 0; round < 8; round++) {
      const eventId = await addEvent();
      const family = await add({ phone: `98765 4321${round}`, eventIds: [eventId] });
      const [deleted, sent] = await Promise.allSettled([
        deleteEvent(user, wedding, new ObjectId(eventId), { seenReplies: 0 }),
        submitRsvp(tokenOf(family), rsvp(eventId, 3)),
      ]);
      // Whoever is told that it worked must be right.
      const { eventIds, replies } = await read(family);
      expect(deleted.status === "fulfilled").toBe(eventIds.length === 0);
      expect(sent.status === "fulfilled").toBe(replies.length === 1);
    }
  });

  it("leaves other weddings' invitations alone", async () => {
    const mine = await team();
    const other = await team();
    const family = await other.add();
    await deleteEvent(mine.user, mine.wedding, new ObjectId(other.sangeet), {
      seenReplies: 0,
    });
    expect(await other.read(family)).toEqual(family);
  });

  it("hides an event ID that was left behind, and the family can still be changed", async () => {
    const { add, read, update, sangeet } = await team();
    const family = await add();
    const gone = new ObjectId();
    await invitations().updateOne(
      {},
      { $push: { eventIds: gone, replies: { eventId: gone, headcount: 3 } } as never },
    );
    expect(await read(family)).toEqual(family);
    await update(family, { familyName: "Nair clan" });
    expect((await invitations().findOne())!.eventIds).toEqual([new ObjectId(sangeet)]);
  });
});

describe("summing up replies", () => {
  const events: InvitedEvent[] = ["a", "b", "c"].map((id) => ({
    id,
    name: id,
    day: null,
    isClosed: id === "c",
  }));
  const reply = (eventId: string, headcount: number): Reply => ({
    eventId,
    status: headcount ? "coming" : "not_coming",
    headcount,
    repliedOn: "2027-01-10",
  });
  const family = (eventIds: string, ...replies: Reply[]) => ({
    eventIds: [...eventIds],
    replies,
  });

  it.each([
    [family("ab"), "Waiting for reply", "waiting"],
    [family("ab", reply("a", 2)), "Replied to 1 of 2", "waiting"],
    [family("ac", reply("a", 2)), "Replied to 1 of 2", "replied"],
    [family("ab", reply("a", 2), reply("b", 1)), "Coming to both", "replied"],
    [family("ab", reply("a", 2), reply("b", 0)), "Coming to 1 of 2", "replied"],
    [family("a", reply("a", 2)), "Coming", "replied"],
    [family("a", reply("a", 0)), "Not coming", "replied"],
    [family("c"), "Didn’t reply", "none"],
    [family(""), "Not invited to any event", "none"],
  ])("%o", (one, text, state) => {
    expect(summarize(one, events)).toEqual({ text, state });
  });

  it("counts people and families", () => {
    const all = [family("ab", reply("a", 4)), family("a", reply("a", 0)), family("a")];
    expect(countReplies("a", all)).toEqual({ invited: 3, people: 4, missing: 1 });
    expect(countReplies("c", all)).toEqual({ invited: 0, people: 0, missing: 0 });
    expect(countReplied(all, events)).toEqual({ replied: 1, partly: 1 });
  });
});

describe("the heading of the list", () => {
  const events = ["a", "b"].map((id) => ({ id, name: id, day: null, isClosed: false }));
  const answer = (eventId: string): Reply => ({
    eventId,
    status: "coming",
    headcount: 4,
    repliedOn: "2027-01-10",
  });
  const none = { eventIds: ["a", "b"], replies: [] };
  const partly = { eventIds: ["a", "b"], replies: [answer("a")] };
  const all = { eventIds: ["a"], replies: [answer("a")] };

  it.each([
    [[none], "1 family invited, no reply yet."],
    [[partly], "1 family invited, and they have replied to some events."],
    [[all], "1 family invited, and they have replied."],
    [[none, none], "2 families invited, none have replied."],
    [[none, partly], "2 families invited, 1 has replied to some events."],
    [[none, all], "2 families invited, 1 has replied."],
    [
      [all, all, partly],
      "3 families invited, 2 have replied and 1 has replied to some events.",
    ],
  ])("%o", (families, text) => {
    expect(describeReplies(families, events)).toBe(text);
  });
});

describe("searching by number", () => {
  it.each([
    ["98765 01234", "+91 98765"],
    ["98765 01234", "098765"],
    ["98765 01234", "+91 98765 01234"],
    ["98765 01234", "+9"],
    ["98765 01234", "919876"],
    ["98765 01234", "01234"],
    ["+91 98765 01234", "098765"],
    ["098765 01234", "+91 98765"],
    ["0484 234 5678", "+91 484"],
    ["+44 20 7946 0018", "0044 20"],
  ])("%s is found by %s", (phone, typed) => {
    expect(phoneMatches(phone, typed)).toBe(true);
  });

  it.each([
    ["98765 01234", "+91 01234"],
    ["98765 01234", "+91 98764"],
    ["+44 20 7946 0018", "+91"],
  ])("%s isn't found by %s", (phone, typed) => {
    expect(phoneMatches(phone, typed)).toBe(false);
  });
});

describe("WhatsApp links", () => {
  it.each([
    ["98765 43210", "919876543210"],
    ["+91 98765 43210", "919876543210"],
    ["098765 43210", "919876543210"],
    ["+44 (0)20 7946 0018", "442079460018"],
    ["001 212 555 0100", "12125550100"],
    // Not clearly a mobile number, so WhatsApp asks whom to send it to.
    ["0484 234 5678", ""],
    ["212 555 0100", ""],
  ])("%s", (phone, digits) => {
    expect(whatsAppLink(phone, "Hi & welcome")).toBe(
      `https://wa.me/${digits}?text=Hi%20%26%20welcome`,
    );
  });
});
