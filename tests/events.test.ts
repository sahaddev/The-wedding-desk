import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addStepAction,
  createEventAction,
  deleteEventAction,
  updateEventAction,
} from "@/app/(team)/weddings/[id]/events/actions";
import { indianToday } from "@/lib/dates";
import {
  addStep,
  createEvent,
  deleteEvent,
  getEvent,
  getEvents,
  getUpcomingEvents,
  removeStep,
  updateEvent,
  updateStep,
  updateWeddingAndEvent,
} from "@/modules/events/events";
import { isOver, orderSteps } from "@/modules/events/times";
import type { EventDetails, WeddingEvent } from "@/modules/events/types";
import { createWedding, getWedding, updateWedding } from "@/modules/weddings/weddings";
import { createTestDatabase } from "./support/database";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const database = createTestDatabase();
const events = () => database.db.collection("events");
const weddings = () => database.db.collection("weddings");
const memberships = () => database.db.collection("memberships");

const inDays = (days: number) => indianToday(new Date(Date.now() + days * 86_400_000));
const WEDDING_DAY = inDays(100);

const EMPTY: EventDetails = {
  name: "Sangeet",
  day: inDays(99),
  startTime: null,
  endTime: null,
  venue: null,
  mapUrl: null,
  notes: null,
};
const FULL: EventDetails = {
  name: "Sangeet night",
  day: inDays(98),
  startTime: "18:00",
  endTime: "01:00",
  venue: "Rose Hall",
  mapUrl: "https://maps.app.goo.gl/AbC123",
  notes: "Sound check\nat 4:45 PM",
};
const SHARED = { day: WEDDING_DAY, startTime: null, venue: null, mapUrl: null };

const form = (changes: Record<string, unknown> = {}) => ({
  ...EMPTY,
  eventId: new ObjectId().toHexString(),
  type: "sangeet",
  ...changes,
});
const weddingForm = (changes: Record<string, unknown> = {}) =>
  form({
    type: "wedding",
    name: "Wedding",
    day: WEDDING_DAY,
    opened: SHARED,
    ...changes,
  });

/** A wedding, and a manager in its team. */
async function team(weddingDate: string | null = WEDDING_DAY) {
  const { weddingId } = await createWedding(new ObjectId(), {
    weddingId: new ObjectId().toHexString(),
    creatorIs: "bride",
    brideName: "Ananya",
    groomName: "Kabir",
    weddingDate,
    city: "Udaipur",
  });
  const user = new ObjectId();
  const wedding = new ObjectId(weddingId);
  await memberships().insertOne({ weddingId: wedding, userId: user, roles: ["manager"] });
  const add = async (input: Record<string, unknown>) =>
    new ObjectId((await createEvent(user, wedding, input)).eventId);
  return { user, wedding, add };
}

beforeEach(async () => {
  await Promise.all([events(), weddings(), memberships()].map((c) => c.deleteMany({})));
});

describe("adding events", () => {
  it("needs only a name and a date", async () => {
    const { user, wedding, add } = await team();
    const id = await add(form());
    expect(await getEvent(user, wedding, id)).toEqual({
      ...EMPTY,
      id: id.toHexString(),
      type: "sangeet",
      schedule: [],
    });
  });

  it("adds nothing by itself, not even the wedding", async () => {
    const { user, wedding } = await team();
    expect(await getEvents(user, wedding)).toEqual([]);
  });

  it("gives each event a private upload token that stays on the server", async () => {
    const { user, wedding, add } = await team();
    const ids = [await add(form()), await add(form())];
    const tokens = (await events().find().toArray()).map((event) => event.uploadToken);
    expect(new Set(tokens).size).toBe(2);
    expect(tokens[0]).toMatch(/^[\w-]{43}$/);
    expect(await getEvent(user, wedding, ids[0]!)).not.toHaveProperty("uploadToken");
  });

  it("adds one event when the same form arrives more than once", async () => {
    const { user, wedding } = await team();
    const same = form();
    await Promise.all([1, 2, 3].map(() => createEvent(user, wedding, same)));
    await createEvent(user, wedding, same);
    // Changed after the first answer got lost, so the change must not vanish silently.
    await expect(
      createEvent(user, wedding, { ...same, venue: "Rose Hall" }),
    ).rejects.toMatchObject({ message: expect.stringContaining("already added") });
    expect(await events().countDocuments()).toBe(1);
  });

  it("refuses an ID that another wedding's event has, and leaves that event alone", async () => {
    const mine = await team();
    const other = await team();
    const id = await other.add(form());
    const before = await events().findOne({ _id: id });
    await expect(
      mine.add(form({ eventId: id.toHexString(), name: "Mine" })),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "We couldn’t add the event. Please try again.",
    });
    expect(await events().find().toArray()).toEqual([before]);
  });

  it("names each field that is wrong and saves nothing", async () => {
    const { user, wedding } = await team();
    const wrong = {
      name: "\u200B",
      day: "2099-02-30",
      startTime: "25:00",
      endTime: "6pm",
      venue: "x".repeat(151),
      mapUrl: "https://evil.test/maps",
      notes: "x".repeat(1001),
    };
    const error = await createEvent(user, wedding, form(wrong)).catch((e) => e);
    expect(Object.keys(error.fields).sort()).toEqual(Object.keys(wrong).sort());
    expect(await events().countDocuments()).toBe(0);
  });

  it.each([
    [{ day: null }, { day: "Enter a valid date" }],
    [{ day: inDays(-1) }, { day: "Choose today or a later date" }],
    [{ day: "9999-12-31" }, { day: "Choose a date within the next 5 years" }],
    [{ type: "party" }, { type: "Choose one of these" }],
    [{ endTime: "20:00" }, { startTime: "Add a start time too" }],
    [
      { startTime: "20:00", endTime: "20:00" },
      { endTime: "Choose a different time from the start" },
    ],
  ])("refuses %o", async (changes, fields) => {
    const { user, wedding } = await team();
    await expect(createEvent(user, wedding, form(changes))).rejects.toMatchObject({
      code: "INVALID_INPUT",
      fields,
    });
  });
});

describe("how long an event lasts", () => {
  it("can be up to 16 hours, also past midnight", async () => {
    const { add } = await team();
    await add(form({ startTime: "18:00", endTime: "10:00" }));
    await add(form({ startTime: "06:00", endTime: "22:00" }));
    for (const [startTime, endTime] of [
      ["18:00", "17:00"],
      ["18:00", "10:01"],
      ["06:00", "22:01"],
    ]) {
      await expect(add(form({ startTime, endTime }))).rejects.toMatchObject({
        fields: { endTime: "An event can last up to 16 hours. Check both times" },
      });
    }
    expect(await events().countDocuments()).toBe(2);
  });

  it("hides an end saved before there was a limit", async () => {
    const { user, wedding, add } = await team();
    const id = await add(form({ startTime: "18:00", endTime: "23:00" }));
    await events().updateOne({ _id: id }, { $set: { endTime: "17:00" } });
    expect(await getEvent(user, wedding, id)).toMatchObject({ endTime: null });
  });

  it("is over at its end, or after a sensible time without one", () => {
    const over = (changes: Partial<WeddingEvent>, now: string) =>
      isOver(
        {
          ...EMPTY,
          id: "1",
          type: "custom",
          schedule: [],
          day: "2027-02-14",
          ...changes,
        },
        now,
      );
    const morning = { startTime: "09:00", endTime: "11:00" };
    expect(over(morning, "2027-02-14T10:59")).toBe(false);
    expect(over(morning, "2027-02-14T11:00")).toBe(true);
    const night = { startTime: "18:00", endTime: "01:00" };
    expect(over(night, "2027-02-15T00:59")).toBe(false);
    expect(over(night, "2027-02-15T01:00")).toBe(true);

    const noEnd = { startTime: "19:00" };
    expect(over(noEnd, "2027-02-14T22:59")).toBe(false);
    expect(over(noEnd, "2027-02-14T23:00")).toBe(true);
    const schedule = [
      { id: "1", time: "10:00", title: "Decoration" },
      { id: "2", time: "05:30", title: "Vidaai" },
    ];
    expect(over({ ...noEnd, schedule }, "2027-02-15T05:29")).toBe(false);
    expect(over({ ...noEnd, schedule }, "2027-02-15T05:30")).toBe(true);

    expect(over({}, "2027-02-14T23:59")).toBe(false);
    expect(over({}, "2027-02-15T00:00")).toBe(true);
    expect(over({ day: null }, "2099-01-01T00:00")).toBe(false);
  });
});

describe("today at the wedding", () => {
  afterEach(() => void vi.useRealTimers());

  /** 3 PM on 13 Feb in New York is already 14 Feb in India. */
  async function newYork() {
    vi.useFakeTimers({ now: new Date("2027-02-13T20:00:00Z"), toFake: ["Date"] });
    const made = await team("2027-06-20");
    await weddings().updateOne({}, { $set: { timeZone: "America/New_York" } });
    return made;
  }

  it("lets an event be added or moved to today there, but not to yesterday", async () => {
    const { user, wedding, add } = await newYork();
    const id = await add(form({ day: "2027-02-13" }));
    await expect(add(form({ day: "2027-02-12" }))).rejects.toMatchObject({
      fields: { day: "Choose today or a later date" },
    });
    const later = { ...EMPTY, day: "2027-02-20" };
    await updateEvent(user, wedding, id, {
      ...later,
      opened: { ...EMPTY, day: "2027-02-13" },
    });
    await updateEvent(user, wedding, id, { ...EMPTY, day: "2027-02-13", opened: later });
    expect(await getEvent(user, wedding, id)).toMatchObject({ day: "2027-02-13" });
  });

  it("does the same for the wedding date, by the time zone being saved", async () => {
    const { user, wedding } = await newYork();
    const opened = await getWedding(user, wedding);
    const today = { ...opened, weddingDate: "2027-02-13", opened };
    await expect(
      updateWedding(user, wedding, { ...today, timeZone: "Asia/Kolkata" }),
    ).rejects.toMatchObject({ fields: { weddingDate: "Choose today or a later date" } });
    await updateWedding(user, wedding, today);
    expect(await getWedding(user, wedding)).toMatchObject({ weddingDate: "2027-02-13" });
  });
});

describe("the list", () => {
  it("follows the day, then the time, with undecided ones last", async () => {
    const { user, wedding, add } = await team();
    await add(form({ name: "Reception", day: inDays(101) }));
    await add(form({ name: "No time", day: inDays(98) }));
    await add(form({ name: "Mehndi", day: inDays(98), startTime: "16:00" }));
    await add(form({ name: "Haldi", day: inDays(98), startTime: "09:30" }));
    await add(weddingForm());
    const names = (await getEvents(user, wedding)).map(({ name }) => name);
    expect(names).toEqual(["Haldi", "Mehndi", "No time", "Wedding", "Reception"]);
  });

  it("gives the dashboard the next three, from today where the wedding is", async () => {
    const { user, wedding, add } = await team();
    for (const days of [1, 2, 3, 4])
      await add(form({ name: `${days}`, day: inDays(days) }));
    const names = async (now?: Date) =>
      (await getUpcomingEvents(user, wedding, now)).upcoming.map(({ name }) => name);
    expect(await names()).toEqual(["1", "2", "3"]);
    expect(await names(new Date(`${inDays(3)}T12:00:00+05:30`))).toEqual(["3", "4"]);
    // Just after midnight in India, it is still the day before in New York.
    const midnight = new Date(`${inDays(4)}T00:30:00+05:30`);
    expect(await names(midnight)).toEqual(["4"]);
    await weddings().updateOne({}, { $set: { timeZone: "America/New_York" } });
    expect(await names(midnight)).toEqual(["3", "4"]);
    expect(await getUpcomingEvents(user, wedding, new Date("2099-01-01"))).toEqual({
      upcoming: [],
      hasEvents: true,
    });
  });
});

describe("editing events", () => {
  it("saves every detail, and nothing else", async () => {
    const { user, wedding, add } = await team();
    const id = await add(form());
    const before = await events().findOne({ _id: id });
    await updateEvent(user, wedding, id, { ...FULL, type: "haldi", opened: EMPTY });
    expect(await events().findOne({ _id: id })).toEqual({
      ...before,
      ...FULL,
      updatedAt: expect.any(Date),
    });
  });

  it("doesn't undo what someone else saved in the meantime", async () => {
    const { user, wedding, add } = await team();
    const id = await add(form());
    const theirs = { ...EMPTY, notes: "Call the band" };
    await updateEvent(user, wedding, id, { ...theirs, opened: EMPTY });
    await expect(
      updateEvent(user, wedding, id, { ...FULL, opened: EMPTY }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await getEvent(user, wedding, id)).toMatchObject(theirs);
    await updateEvent(user, wedding, id, { ...FULL, opened: theirs });
    await updateEvent(user, wedding, id, { ...FULL, opened: theirs }); // sent again
    expect(await getEvent(user, wedding, id)).toMatchObject(FULL);
  });

  it("saves only one of two forms sent at the same moment", async () => {
    const { user, wedding, add } = await team();
    const id = await add(form());
    const results = await Promise.allSettled(
      ["Rose Hall", "Lawn"].map((venue) =>
        updateEvent(user, wedding, id, { ...EMPTY, venue, opened: EMPTY }),
      ),
    );
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
  });

  it("keeps a day that has passed, but can't remove the day", async () => {
    const { user, wedding, add } = await team();
    const id = await add(form());
    const passed = { ...EMPTY, day: inDays(-5) };
    await events().updateOne({ _id: id }, { $set: { day: passed.day } });
    const next = { ...passed, venue: "Rose Hall" };
    await updateEvent(user, wedding, id, { ...next, opened: passed });
    await expect(
      updateEvent(user, wedding, id, { ...next, day: null, opened: next }),
    ).rejects.toMatchObject({ fields: { day: "Enter a valid date" } });
  });
});

describe("the Wedding event", () => {
  const place = { startTime: "10:30", venue: "Lakeview Palace", mapUrl: FULL.mapUrl };

  it("changes the wedding's own details when it is added and edited", async () => {
    const { user, wedding, add } = await team();
    const id = await add(weddingForm({ ...place, endTime: "13:00" }));
    expect(await getWedding(user, wedding)).toMatchObject({
      ...place,
      weddingDate: WEDDING_DAY,
      city: "Udaipur",
    });
    const opened = await getEvent(user, wedding, id);
    const moved = { ...opened, day: inDays(120), venue: "City Palace" };
    await updateEvent(user, wedding, id, { ...moved, opened });
    expect(await getWedding(user, wedding)).toMatchObject({
      weddingDate: inDays(120),
      venue: "City Palace",
    });
  });

  it("follows a change in Edit details, also when the date becomes undecided", async () => {
    const { user, wedding, add } = await team();
    const id = await add(weddingForm({ ...place, endTime: "13:00" }));
    const opened = await getWedding(user, wedding);
    const later = { ...opened, weddingDate: inDays(130), venue: null };
    await updateWedding(user, wedding, { ...later, opened });
    expect(await getEvent(user, wedding, id)).toMatchObject({
      day: inDays(130),
      startTime: "10:30",
      endTime: "13:00",
      venue: null,
    });
    await updateWedding(user, wedding, { ...later, weddingDate: null, opened: later });
    const undecided = await getEvent(user, wedding, id);
    expect(undecided).toMatchObject({ day: null, startTime: null, endTime: null });

    const notes = { ...undecided, notes: "Ask the priest" };
    await updateEvent(user, wedding, id, { ...notes, opened: undecided });
    expect(await getEvent(user, wedding, id)).toMatchObject({
      day: null,
      notes: "Ask the priest",
    });
  });

  it("loses its end time when a new start in Edit details makes it wrong", async () => {
    const start = async (from: string | null, to: string | null, endTime: string) => {
      const { user, wedding, add } = await team();
      const id = await add(weddingForm({ startTime: "10:00", endTime: "11:00" }));
      await weddings().updateOne({ _id: wedding }, { $set: { startTime: from } });
      await events().updateOne({ _id: id }, { $set: { endTime } });
      const opened = await getWedding(user, wedding);
      const input = { ...opened, startTime: to, opened };
      const { clearedEndTime } = await updateWeddingAndEvent(user, wedding, input);
      // Another start later must not bring the old end back.
      const record = await events().findOne({ _id: id });
      return [clearedEndTime, record?.endTime];
    };
    expect(await start("19:00", "20:00", "23:00")).toEqual([false, "23:00"]);
    expect(await start("19:00", "19:00", "23:00")).toEqual([false, "23:00"]);
    expect(await start("18:00", "21:00", "01:00")).toEqual([false, "01:00"]);
    expect(await start("19:00", "23:30", "23:00")).toEqual([true, null]);
    expect(await start("19:00", "23:00", "23:00")).toEqual([true, null]);
    expect(await start("08:00", "19:00", "10:00")).toEqual([true, null]);
    expect(await start("19:00", "06:00", "23:00")).toEqual([true, null]);
    expect(await start("19:00", null, "23:00")).toEqual([true, null]);
    // These ends were already hidden, so clearing them is no news.
    expect(await start("23:30", "19:00", "23:00")).toEqual([false, null]);
    expect(await start(null, "19:00", "23:00")).toEqual([false, null]);
  });

  it("keeps its end time when Edit details can't be saved", async () => {
    const { user, wedding, add } = await team();
    const id = await add(weddingForm({ startTime: "19:00", endTime: "23:00" }));
    const opened = await getWedding(user, wedding);
    const input = { ...opened, startTime: null };
    await expect(
      updateWeddingAndEvent(user, wedding, {
        ...input,
        opened: { ...opened, city: "x" },
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      updateWeddingAndEvent(new ObjectId(), wedding, { ...input, opened }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await getEvent(user, wedding, id)).toMatchObject({ endTime: "23:00" });
  });

  it("has no time without a date, like Edit details", async () => {
    const { user, wedding, add } = await team();
    const id = await add(weddingForm());
    // Saved before the two pages agreed.
    const old = { weddingDate: null, startTime: "18:00" };
    await weddings().updateOne({ _id: wedding }, { $set: old });
    const opened = await getEvent(user, wedding, id);
    expect(opened).toMatchObject({ day: null, startTime: null });
    const timed = { ...opened, notes: "x", startTime: "18:00", endTime: "21:00" };
    await updateEvent(user, wedding, id, { ...timed, opened });
    expect(await getEvent(user, wedding, id)).toMatchObject({
      startTime: null,
      endTime: null,
      notes: "x",
    });
    expect(await getWedding(user, wedding)).toMatchObject({ startTime: null });
  });

  it("gives an undecided wedding its date", async () => {
    const { user, wedding, add } = await team(null);
    await add(weddingForm({ opened: { ...SHARED, day: null } }));
    expect(await getWedding(user, wedding)).toMatchObject({ weddingDate: WEDDING_DAY });
  });

  it("doesn't undo a newer change to the wedding's details", async () => {
    const { user, wedding, add } = await team();
    const id = await add(weddingForm());
    const opened = await getWedding(user, wedding);
    await updateWedding(user, wedding, { ...opened, venue: "Lakeview Palace", opened });
    const stale = { ...EMPTY, name: "Wedding", day: WEDDING_DAY };
    await expect(
      updateEvent(user, wedding, id, { ...stale, notes: "x", opened: stale }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await deleteEvent(user, wedding, id, { seenReplies: 0 });
    await expect(createEvent(user, wedding, weddingForm())).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await getWedding(user, wedding)).toMatchObject({ venue: "Lakeview Palace" });
    expect(await events().countDocuments()).toBe(0);
  });

  it("can exist only once, even when two are added at the same moment", async () => {
    const { user, wedding } = await team();
    const results = await Promise.allSettled(
      [1, 2, 3].map(() => createEvent(user, wedding, weddingForm())),
    );
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(await events().countDocuments()).toBe(1);
    await expect(createEvent(user, wedding, weddingForm())).rejects.toMatchObject({
      fields: { type: expect.stringContaining("already added") },
    });
    const other = await team();
    await other.add(weddingForm());
  });

  it("leaves the wedding's details alone when it is deleted", async () => {
    const { user, wedding, add } = await team();
    await deleteEvent(user, wedding, await add(weddingForm(place)), { seenReplies: 0 });
    expect(await getWedding(user, wedding)).toMatchObject({
      ...place,
      weddingDate: WEDDING_DAY,
    });
  });
});

describe("the timeline", () => {
  const step = (time: string, title: string) => ({
    id: new ObjectId().toHexString(),
    time,
    title,
  });

  it("adds, changes and removes steps, in order", async () => {
    const { user, wedding, add } = await team();
    const id = await add(form());
    const [dinner, arrive] = [step("21:00", "Dinner"), step("18:00", "Guests arrive")];
    await addStep(user, wedding, id, dinner);
    await addStep(user, wedding, id, arrive);
    await addStep(user, wedding, id, arrive); // sent again
    await expect(
      addStep(user, wedding, id, { ...arrive, title: "Welcome" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const titles = async () =>
      (await getEvent(user, wedding, id)).schedule.map(({ title }) => title);
    expect(await titles()).toEqual(["Guests arrive", "Dinner"]);

    const early = { ...dinner, time: "17:00" };
    await updateStep(user, wedding, id, { ...early, opened: dinner });
    await updateStep(user, wedding, id, { ...early, opened: dinner }); // sent again
    expect(await titles()).toEqual(["Dinner", "Guests arrive"]);

    await removeStep(user, wedding, id, { ...arrive, opened: arrive });
    await removeStep(user, wedding, id, { ...arrive, opened: arrive });
    expect(await titles()).toEqual(["Dinner"]);
  });

  it("keeps every step when several people add at the same moment", async () => {
    const { user, wedding, add } = await team();
    const id = await add(form());
    const steps = ["10:00", "11:00", "12:00", "13:00"].map((time) => step(time, time));
    await Promise.all(steps.map((one) => addStep(user, wedding, id, one)));
    expect((await getEvent(user, wedding, id)).schedule).toEqual(steps);
  });

  it("doesn't undo or remove what someone else changed", async () => {
    const { user, wedding, add } = await team();
    const id = await add(form());
    const dinner = step("21:00", "Dinner");
    await addStep(user, wedding, id, dinner);
    const theirs = { ...dinner, time: "20:00" };
    await updateStep(user, wedding, id, { ...theirs, opened: dinner });
    const mine = { ...dinner, title: "Buffet", opened: dinner };
    for (const change of [updateStep, removeStep]) {
      await expect(change(user, wedding, id, mine)).rejects.toMatchObject({
        code: "CONFLICT",
      });
    }
    expect((await getEvent(user, wedding, id)).schedule).toEqual([theirs]);
    await removeStep(user, wedding, id, { ...theirs, opened: theirs });
    await expect(updateStep(user, wedding, id, mine)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("checks each step and stops at 50", async () => {
    const { user, wedding, add } = await team();
    const id = await add(form());
    await expect(
      addStep(user, wedding, id, step("9pm", " \u200B ")),
    ).rejects.toMatchObject({
      fields: { time: "Enter a valid time", title: "Fill this in" },
    });
    const full = Array.from({ length: 49 }, () => step("10:00", "x"));
    await events().updateOne({ _id: id }, { $set: { schedule: full } });
    await addStep(user, wedding, id, step("11:00", "Last"));
    await expect(
      addStep(user, wedding, id, step("12:00", "One more")),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it.each([
    ["18:00", null, ["17:00", "21:00", "00:30"]],
    ["20:00", "06:00", ["19:00", "23:00", "05:30"]],
    ["04:00", "07:00", ["03:30", "04:15", "06:00"]],
    ["10:30", null, ["04:30", "09:00", "12:00"]],
    [null, null, ["00:30", "18:00"]],
    ["19:00", null, ["09:00", "10:00", "19:00", "05:30", "08:59"]],
    ["19:00", "23:00", ["19:00", "23:00", "07:00"]],
    ["12:30", null, ["08:00", "12:30", "02:00"]],
  ])("orders the steps of an event from %s to %s", (start, end, expected) => {
    const steps = expected.map((time) => step(time, time));
    const ordered = orderSteps([...steps].reverse(), start, end);
    expect(ordered.map(({ time }) => time)).toEqual(expected);
  });
});

describe("other people", () => {
  it("can't see or change an event from outside its wedding", async () => {
    const { user, wedding, add } = await team();
    const id = await add(form());
    const other = await team();
    const one = { id: new ObjectId().toHexString(), time: "10:00", title: "x" };
    const edit = { ...FULL, opened: EMPTY };
    const attempts = [new ObjectId(), other.user].flatMap((stranger) => [
      getEvents(stranger, wedding),
      getEvent(stranger, wedding, id),
      createEvent(stranger, wedding, form()),
      updateEvent(stranger, wedding, id, edit),
      deleteEvent(stranger, wedding, id, { seenReplies: 0 }),
      addStep(stranger, wedding, id, one),
    ]);
    // Someone else's event, sent with the person's own wedding.
    const borrowed = [
      getEvent(other.user, other.wedding, id),
      updateEvent(other.user, other.wedding, id, edit),
      addStep(other.user, other.wedding, id, one),
      updateStep(other.user, other.wedding, id, { ...one, opened: one }),
      removeStep(other.user, other.wedding, id, { ...one, opened: one }),
    ];
    for (const result of await Promise.allSettled([...attempts, ...borrowed])) {
      expect(result).toMatchObject({ reason: { code: "NOT_FOUND" } });
    }
    await deleteEvent(other.user, other.wedding, id, { seenReplies: 0 });
    await expect(
      createEvent(other.user, other.wedding, form({ eventId: id.toHexString() })),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await getEvents(user, wedding)).toMatchObject([{ ...EMPTY, schedule: [] }]);
  });

  it("must be logged in", async () => {
    const { wedding, add } = await team();
    const ids = [wedding.toHexString(), (await add(form())).toHexString()] as const;
    const results = await Promise.all([
      createEventAction(ids[0], form()),
      updateEventAction(...ids, { ...FULL, opened: EMPTY }),
      deleteEventAction(...ids, { seenReplies: 0 }),
      addStepAction(...ids, { id: ids[0], time: "10:00", title: "x" }),
    ]);
    for (const result of results) {
      expect(result).toMatchObject({ ok: false, error: { code: "NOT_LOGGED_IN" } });
    }
    expect(await events().countDocuments()).toBe(1);
  });
});
