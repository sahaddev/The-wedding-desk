import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addStarterTasksAction,
  createTaskAction,
  deleteTaskAction,
  getLatestTaskAction,
  setTaskStatusAction,
  updateTaskAction,
} from "@/app/(team)/weddings/[id]/tasks/actions";
import { indianToday } from "@/lib/dates";
import { createEvent, deleteEvent } from "@/modules/events/events";
import {
  addStarterTasks,
  createTask,
  deleteTask,
  getTask,
  getTasks,
  getTaskSummary,
  setTaskStatus,
  updateTask,
} from "@/modules/tasks/tasks";
import {
  formatDueDay,
  groupOf,
  STARTER_KEYS,
  STARTER_TASKS,
  type TaskDetails,
} from "@/modules/tasks/types";
import { getTeamNames } from "@/modules/team/members";
import { createWedding } from "@/modules/weddings/weddings";
import { createTestDatabase } from "./support/database";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const database = createTestDatabase();
const collection = (name: string) => database.db.collection(name);
const tasks = () => collection("tasks");

const inDays = (days: number) => indianToday(new Date(Date.now() + days * 86_400_000));

const EMPTY: TaskDetails = {
  title: "Book the band",
  assignee: null,
  dueDate: null,
  eventId: null,
  status: "todo",
};

const form = (changes: Record<string, unknown> = {}) => ({
  ...EMPTY,
  taskId: new ObjectId().toHexString(),
  ...changes,
});

/** A wedding with a manager called Meera Shah in its team. */
async function team(name = "Meera Shah") {
  const { weddingId } = await createWedding(new ObjectId(), {
    weddingId: new ObjectId().toHexString(),
    creatorIs: "bride",
    brideName: "Ananya",
    groomName: "Kabir",
    weddingDate: null,
    city: "Udaipur",
  });
  const user = new ObjectId();
  const wedding = new ObjectId(weddingId);
  await addMember(wedding, user, name);
  const add = async (changes?: Record<string, unknown>) =>
    new ObjectId((await createTask(user, wedding, form(changes))).taskId);
  const addEvent = async () =>
    (
      await createEvent(user, wedding, {
        eventId: new ObjectId().toHexString(),
        type: "sangeet",
        name: "Sangeet",
        day: inDays(30),
        startTime: null,
        endTime: null,
        venue: null,
        mapUrl: null,
        notes: null,
      })
    ).eventId;
  return { user, wedding, add, addEvent };
}

async function addMember(weddingId: ObjectId, userId: ObjectId, name: string) {
  await collection("users").insertOne({
    _id: userId,
    name,
    email: `${userId.toHexString()}@example.test`,
  });
  await collection("memberships").insertOne({
    weddingId,
    userId,
    roles: ["manager"],
    createdAt: new Date(),
  });
}

beforeEach(async () => {
  const names = ["tasks", "events", "weddings", "memberships", "users"];
  await Promise.all(names.map((name) => collection(name).deleteMany({})));
});

describe("one spelling for each person", () => {
  const names = async (user: ObjectId, wedding: ObjectId) =>
    (await getTasks(user, wedding)).map(({ assignee }) => assignee).sort();

  it("gives a name the spelling it already has on another task", async () => {
    const { user, wedding, add } = await team();
    await add({ assignee: "Uncle Ravi" });
    await add({ assignee: "uncle  RAVI" });
    const other = await add();
    const changed = { ...EMPTY, assignee: "uncle ravi", opened: EMPTY };
    await updateTask(user, wedding, other, changed);
    await updateTask(user, wedding, other, changed); // the same form again
    expect(await names(user, wedding)).toEqual(Array(3).fill("Uncle Ravi"));
  });

  it("lets the only task with a name correct its spelling", async () => {
    const { user, wedding, add } = await team();
    const id = await add({ assignee: "uncle ravi" });
    await updateTask(user, wedding, id, {
      ...EMPTY,
      assignee: "Uncle Ravi",
      opened: { ...EMPTY, assignee: "uncle ravi" },
    });
    expect(await names(user, wedding)).toEqual(["Uncle Ravi"]);
  });

  describe("when someone spells it in another way", () => {
    const named = (assignee: string | null, title = EMPTY.title) => ({
      ...EMPTY,
      title,
      assignee,
    });
    const change = (from: TaskDetails, to: TaskDetails) => ({ ...to, opened: from });

    it("corrects the other tasks, and says how many", async () => {
      const { user, wedding, add } = await team();
      const id = await add({ assignee: "uncle ravi" });
      const finished = await add({ assignee: "uncle ravi", status: "done" });
      await add({ assignee: "uncle ravi" });
      await add({ assignee: "Ravi" });
      const elsewhere = await team("Rohan Mehta");
      await elsewhere.add({ assignee: "uncle ravi" });
      const before = await tasks().findOne({ _id: finished });

      const form = change(named("uncle ravi"), named("Uncle Ravi"));
      const other = { name: "Uncle Ravi", otherTasks: 2 };
      expect(await updateTask(user, wedding, id, form)).toEqual({ respelled: other });
      expect(await updateTask(user, wedding, id, form)).toEqual({ respelled: null });
      expect(await names(user, wedding)).toEqual([
        "Ravi",
        ...Array(3).fill("Uncle Ravi"),
      ]);
      expect(await names(elsewhere.user, elsewhere.wedding)).toEqual(["uncle ravi"]);
      const after = await tasks().findOne({ _id: finished });
      expect(after?.updatedAt).toEqual(before?.updatedAt);
    });

    it("isn't a conflict for a form that was open on another task", async () => {
      const { user, wedding, add } = await team();
      const id = await add({ assignee: "uncle ravi" });
      const open = await add({ assignee: "uncle ravi" });
      const correct = change(named("uncle ravi"), named("Uncle Ravi"));
      await updateTask(user, wedding, id, correct);

      const late = change(named("uncle ravi"), named("uncle ravi", "New title"));
      await updateTask(user, wedding, open, late);
      expect(await getTask(user, wedding, open)).toMatchObject(
        named("Uncle Ravi", "New title"),
      );
      expect(await names(user, wedding)).toEqual(["Uncle Ravi", "Uncle Ravi"]);

      // Another person for the task is still fine, and so is nobody.
      const someoneElse = change(named("uncle ravi", "New title"), named("Kiran"));
      await updateTask(user, wedding, open, someoneElse);
      expect((await getTask(user, wedding, open)).assignee).toBe("Kiran");
    });

    it("is a conflict when two people choose different spellings", async () => {
      const { user, wedding, add } = await team();
      const id = await add({ assignee: "uncle ravi" });
      const open = await add({ assignee: "uncle ravi" });
      const correct = change(named("uncle ravi"), named("Uncle Ravi"));
      await updateTask(user, wedding, id, correct);
      const late = change(named("uncle ravi"), named("UNCLE RAVI"));
      await expect(updateTask(user, wedding, open, late)).rejects.toMatchObject({
        code: "CONFLICT",
      });
      expect(await names(user, wedding)).toEqual(["Uncle Ravi", "Uncle Ravi"]);
    });

    it("leaves a team member's name as their account has it", async () => {
      const { user, wedding, add } = await team();
      const id = await add({ assignee: "Meera Shah" });
      await add({ assignee: "Meera Shah" });
      const form = change(named("Meera Shah"), named("MEERA SHAH"));
      expect(await updateTask(user, wedding, id, form)).toEqual({ respelled: null });
      expect(await names(user, wedding)).toEqual(["Meera Shah", "Meera Shah"]);
    });
  });

  it("prefers a team member's own spelling, and ignores other weddings", async () => {
    const one = await team();
    const other = await team("Rohan Mehta");
    await one.add({ assignee: "RAVI" });
    await other.add({ assignee: "ravi" });
    await one.add({ assignee: "meera shah" });
    expect(await names(one.user, one.wedding)).toEqual(["Meera Shah", "RAVI"]);
    expect(await names(other.user, other.wedding)).toEqual(["ravi"]);
  });
});

describe("adding a task", () => {
  it("needs only a title", async () => {
    const { user, wedding, add } = await team();
    const id = await add();
    expect(await getTask(user, wedding, id)).toEqual({ ...EMPTY, id: id.toHexString() });
  });

  it("names each field that is wrong and saves nothing", async () => {
    const { add } = await team();
    const wrong = {
      title: "\u200B",
      assignee: "x".repeat(101),
      dueDate: "2099-02-30",
      eventId: "1",
      status: "later",
    };
    const error = await add(wrong).catch((e) => e);
    expect(Object.keys(error.fields).sort()).toEqual(Object.keys(wrong).sort());
    expect(await tasks().countDocuments()).toBe(0);
  });

  it("refuses a day that has passed or a mistyped year", async () => {
    const { add } = await team();
    for (const dueDate of [inDays(-1), "2207-01-01"]) {
      await expect(add({ dueDate })).rejects.toMatchObject({
        fields: { dueDate: expect.any(String) },
      });
    }
  });

  it("treats a name made of invisible characters as empty", async () => {
    const { user, wedding, add } = await team();
    const id = await add({ assignee: "\u200B\u2800" });
    expect(await getTask(user, wedding, id)).toMatchObject({ assignee: null });
  });

  it("adds one task when the same form arrives more than once", async () => {
    const { user, wedding } = await team();
    const same = form({ assignee: "meera shah" });
    await Promise.all([1, 2, 3].map(() => createTask(user, wedding, same)));
    await createTask(user, wedding, same);
    await expect(
      createTask(user, wedding, { ...same, title: "Another" }),
    ).rejects.toMatchObject({ message: expect.stringContaining("already added") });
    expect(await tasks().countDocuments()).toBe(1);
  });
});

describe("who is doing it", () => {
  it("links a team member by name, and keeps any other name as typed", async () => {
    const { user, wedding, add } = await team();
    await add({ assignee: " meera  shah " });
    await add({ assignee: "Ravi  uncle" });
    const saved = await tasks().find().sort({ createdAt: 1 }).toArray();
    expect(saved.map(({ assignee }) => assignee)).toEqual([
      { userId: user, name: "Meera Shah" },
      { userId: null, name: "Ravi uncle" },
    ]);
    expect(await getTeamNames(user, wedding)).toEqual(["Meera Shah"]);
  });

  it("links neither of two members with the same name", async () => {
    const { wedding, add } = await team();
    await addMember(wedding, new ObjectId(), "Meera Shah");
    await add({ assignee: "Meera Shah" });
    expect(await tasks().findOne()).toMatchObject({
      assignee: { userId: null, name: "Meera Shah" },
    });
  });

  it("doesn't link someone from another wedding's team", async () => {
    const { user, wedding, add } = await team();
    await team("Rohan Mehta");
    await add({ assignee: "Rohan Mehta" });
    expect(await tasks().findOne()).toMatchObject({ assignee: { userId: null } });
    expect(await getTeamNames(user, wedding)).toEqual(["Meera Shah"]);
  });
});

describe("linking an event", () => {
  it("accepts only an event of the same wedding", async () => {
    const { user, wedding, add, addEvent } = await team();
    const eventId = await addEvent();
    const id = await add({ eventId });
    expect(await getTask(user, wedding, id)).toMatchObject({ eventId });

    const theirs = await (await team()).addEvent();
    await expect(add({ eventId: theirs })).rejects.toMatchObject({
      fields: { eventId: expect.any(String) },
    });
    await expect(
      updateTask(user, wedding, id, {
        ...EMPTY,
        eventId: theirs,
        opened: { ...EMPTY, eventId },
      }),
    ).rejects.toMatchObject({ fields: { eventId: expect.any(String) } });
  });

  it("keeps the task without its event when the event is deleted", async () => {
    const { user, wedding, add, addEvent } = await team();
    const [eventId, other] = [await addEvent(), await addEvent()];
    const id = await add({ eventId });
    const otherId = await add({ eventId: other });
    await deleteEvent(user, wedding, new ObjectId(eventId), { seenReplies: 0 });
    expect(await tasks().findOne({ _id: id })).toMatchObject({ eventId: null });
    expect(await getTask(user, wedding, otherId)).toMatchObject({ eventId: other });
  });

  it("hides a link to an event that no longer exists", async () => {
    const { user, wedding, add } = await team();
    const id = await add();
    await tasks().updateOne({ _id: id }, { $set: { eventId: new ObjectId() } });
    expect(await getTask(user, wedding, id)).toMatchObject({ eventId: null });
    // It must not get in the way of the next save either.
    await updateTask(user, wedding, id, { ...EMPTY, title: "New", opened: EMPTY });
  });
});

describe("changing a task", () => {
  it("never undoes someone else's change", async () => {
    const { user, wedding, add } = await team();
    const id = await add();
    await updateTask(user, wedding, id, {
      ...EMPTY,
      assignee: "Ravi uncle",
      opened: EMPTY,
    });
    const late = { ...EMPTY, title: "Book the DJ", opened: EMPTY };
    await expect(updateTask(user, wedding, id, late)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await getTask(user, wedding, id)).toMatchObject({
      title: EMPTY.title,
      assignee: "Ravi uncle",
    });
  });

  it("accepts a status that is already saved, but not another one", async () => {
    const { user, wedding, add } = await team();
    const id = await add();
    await setTaskStatus(user, wedding, id, { status: "done", opened: "todo" });
    const late = { ...EMPTY, title: "New", opened: EMPTY };
    for (const status of ["todo", "in_progress"]) {
      await expect(
        updateTask(user, wedding, id, { ...late, status }),
      ).rejects.toMatchObject({ code: "CONFLICT" });
    }
    await updateTask(user, wedding, id, { ...late, status: "done" });
    expect(await getTask(user, wedding, id)).toMatchObject({
      title: "New",
      status: "done",
    });
  });

  it("accepts the same change twice", async () => {
    const { user, wedding, add } = await team();
    const id = await add();
    const change = { ...EMPTY, status: "in_progress", opened: EMPTY };
    await updateTask(user, wedding, id, change);
    await updateTask(user, wedding, id, change);
    expect(await getTask(user, wedding, id)).toMatchObject({ status: "in_progress" });
  });

  it("lets an overdue task keep its date, but not move to another past day", async () => {
    const { user, wedding, add } = await team();
    const id = await add();
    const overdue = { ...EMPTY, dueDate: inDays(-3) };
    await tasks().updateOne({ _id: id }, { $set: { dueDate: overdue.dueDate } });
    await updateTask(user, wedding, id, { ...overdue, title: "New", opened: overdue });
    await expect(
      updateTask(user, wedding, id, {
        ...overdue,
        dueDate: inDays(-2),
        opened: { ...overdue, title: "New" },
      }),
    ).rejects.toMatchObject({ fields: { dueDate: expect.any(String) } });
  });

  it("ticks and unticks, unless someone else changed the status first", async () => {
    const { user, wedding, add } = await team();
    const id = await add();
    const done = { status: "done", opened: "todo" };
    await setTaskStatus(user, wedding, id, done);
    await setTaskStatus(user, wedding, id, done); // the answer got lost
    await expect(
      setTaskStatus(user, wedding, id, { status: "in_progress", opened: "todo" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await setTaskStatus(user, wedding, id, { status: "todo", opened: "done" });
    expect(await getTask(user, wedding, id)).toMatchObject({ status: "todo" });
  });

  it("says when the task was deleted", async () => {
    const { user, wedding, add } = await team();
    const id = await add();
    await deleteTask(user, wedding, id);
    await deleteTask(user, wedding, id);
    for (const change of [
      () => updateTask(user, wedding, id, { ...EMPTY, opened: EMPTY }),
      () => setTaskStatus(user, wedding, id, { status: "done", opened: "todo" }),
    ]) {
      await expect(change()).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
  });
});

describe("the ready-made tasks", () => {
  const all = { chosen: STARTER_KEYS };

  it("are never added without being asked for", async () => {
    const { user, wedding } = await team();
    expect(await getTasks(user, wedding)).toEqual([]);
  });

  it("adds the chosen ones in order, without dates or people", async () => {
    const { user, wedding } = await team();
    await addStarterTasks(user, wedding, { chosen: ["sangeet", "venue", "venue"] });
    const saved = await getTasks(user, wedding);
    expect(saved.map(({ title }) => title)).toEqual([
      STARTER_TASKS.venue,
      STARTER_TASKS.sangeet,
    ]);
    expect(saved[0]).toMatchObject({ assignee: null, dueDate: null, status: "todo" });
  });

  it("adds each once, also when two people choose at the same moment", async () => {
    const { user, wedding } = await team();
    await Promise.all([1, 2, 3].map(() => addStarterTasks(user, wedding, all)));
    await addStarterTasks(user, wedding, all);
    const titles = (await getTasks(user, wedding)).map(({ title }) => title);
    expect(titles).toEqual(Object.values(STARTER_TASKS));
  });

  it("leaves a list that already has tasks alone", async () => {
    const { user, wedding, add } = await team();
    await add();
    await expect(addStarterTasks(user, wedding, all)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await tasks().countDocuments()).toBe(1);
  });

  it("can be offered to every wedding, and refuses an empty or unknown choice", async () => {
    for (const { user, wedding } of [await team(), await team()]) {
      await addStarterTasks(user, wedding, all);
      expect(await getTasks(user, wedding)).toHaveLength(12);
    }
    const { user, wedding } = await team();
    for (const chosen of [[], ["party"]]) {
      await expect(addStarterTasks(user, wedding, { chosen })).rejects.toMatchObject({
        code: "INVALID_INPUT",
      });
    }
  });
});

describe("the list and the dashboard", () => {
  it("orders by due date, then undated, then the latest finished", async () => {
    const { user, wedding, add } = await team();
    await add({ title: "Undated" });
    await add({ title: "Later", dueDate: inDays(40) });
    const first = await add({ title: "Done first" });
    const second = await add({ title: "Done second" });
    await add({ title: "Soon", dueDate: inDays(2) });
    for (const id of [first, second]) {
      await setTaskStatus(user, wedding, id, { status: "done", opened: "todo" });
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    const titles = (await getTasks(user, wedding)).map(({ title }) => title);
    expect(titles).toEqual(["Soon", "Later", "Undated", "Done second", "Done first"]);
  });

  it("counts what is left and overdue by the day where the wedding is", async () => {
    const { user, wedding, add } = await team();
    for (const title of ["1", "2", "3", "4"]) await add({ title });
    await tasks().updateOne({ title: "3" }, { $set: { dueDate: "2027-02-13" } });
    await tasks().updateOne(
      { title: "4" },
      { $set: { dueDate: "2027-02-01", status: "done" } },
    );
    // 14 Feb in India, and still 13 Feb in New York.
    const now = new Date("2027-02-13T20:00:00Z");
    const summary = await getTaskSummary(user, wedding, now);
    expect(summary).toMatchObject({ left: 3, overdue: 1, hasTasks: true });
    expect(summary.next.map(({ title }) => title)).toEqual(["3", "1", "2"]);

    await collection("weddings").updateOne(
      { _id: wedding },
      { $set: { timeZone: "America/New_York" } },
    );
    expect(await getTaskSummary(user, wedding, now)).toMatchObject({ overdue: 0 });
  });

  it("puts each task in its group", () => {
    const group = (dueDate: string | null, status: TaskDetails["status"] = "todo") =>
      groupOf({ dueDate, status }, "2026-12-30");
    expect(group("2026-12-29")).toBe("overdue");
    expect(group("2026-12-30")).toBe("soon");
    expect(group("2027-01-13")).toBe("soon");
    expect(group("2027-01-14")).toBe("later");
    expect(group(null)).toBe("undated");
    expect(group("2026-12-29", "done")).toBe("done");
  });

  it("shows the year only for a day far away", () => {
    expect(formatDueDay("2027-01-05", "2026-12-30")).toBe("5 Jan");
    expect(formatDueDay("2027-11-05", "2026-12-30")).toBe("5 Nov 2027");
  });
});

describe("other people", () => {
  it("can't see or change a wedding's tasks, also with their own wedding's ID", async () => {
    const mine = await team();
    const other = await team();
    const id = await mine.add();
    const before = await tasks().find().toArray();
    const change = { ...EMPTY, title: "Theirs", opened: EMPTY };
    const tick = { status: "done", opened: "todo" };
    const notFound = { code: "NOT_FOUND" };

    for (const attempt of [
      () => getTasks(other.user, mine.wedding),
      () => getTaskSummary(other.user, mine.wedding),
      () => getTeamNames(other.user, mine.wedding),
      () => createTask(other.user, mine.wedding, form()),
      () => addStarterTasks(other.user, mine.wedding, { chosen: ["venue"] }),
      () => deleteTask(other.user, mine.wedding, id),
      () => getTask(other.user, other.wedding, id),
      () => updateTask(other.user, other.wedding, id, change),
      () => setTaskStatus(other.user, other.wedding, id, tick),
    ]) {
      await expect(attempt()).rejects.toMatchObject(notFound);
    }
    await deleteTask(other.user, other.wedding, id);
    await expect(other.add({ taskId: id.toHexString() })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await getTasks(other.user, other.wedding)).toEqual([]);
    expect(await tasks().find().toArray()).toEqual(before);
  });

  it("must log in before any action", async () => {
    const ids = [new ObjectId().toHexString(), new ObjectId().toHexString()] as const;
    const results = await Promise.all([
      createTaskAction(ids[0], form()),
      addStarterTasksAction(ids[0], { chosen: ["venue"] }),
      updateTaskAction(...ids, {}),
      setTaskStatusAction(...ids, {}),
      deleteTaskAction(...ids),
      getLatestTaskAction(...ids),
    ]);
    for (const result of results) {
      expect(result).toMatchObject({ ok: false, error: { code: "NOT_LOGGED_IN" } });
    }
  });
});
