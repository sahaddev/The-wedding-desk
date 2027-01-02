import "server-only";
import { createHash } from "node:crypto";
import { type ClientSession, MongoServerError, ObjectId, type WithId } from "mongodb";
import { z } from "zod";
import { todayIn } from "@/lib/dates";
import { withTransaction } from "@/lib/db/client";
import { objectId } from "@/lib/ids";
import { requirePermission } from "@/lib/permissions";
import { AppError } from "@/lib/result";
import { optionalText, parseInput, text, upcomingDay } from "@/lib/validation";
import { listEventIds } from "@/modules/events/events";
import { listMembers, type Member } from "@/modules/team/members";
import { readSharedDetails } from "@/modules/weddings/weddings";
import { type TaskRecord, tasks } from "./records";
import {
  groupOf,
  nameKey,
  STARTER_KEYS,
  STARTER_TASKS,
  type StarterTask,
  type Task,
  TASK_STATUSES,
  type TaskDetails,
} from "./types";

const status = z.enum(TASK_STATUSES, "Choose one of these");

const taskDetails = (dueDate: z.ZodType<string>) =>
  z.object({
    title: text(150),
    assignee: optionalText(100).transform((name) => name && name.replace(/\s+/g, " ")),
    dueDate: dueDate.nullable(),
    eventId: objectId.nullable(),
    status,
  });

// What a form started from. It is only ever compared with what is saved.
const openedTask = z.object({
  opened: z.object({
    title: z.string(),
    assignee: z.string().nullable(),
    dueDate: z.string().nullable(),
    eventId: z.string().nullable(),
    status,
  }),
});

const isSame = (one: TaskDetails, other: TaskDetails) =>
  one.title === other.title &&
  one.assignee === other.assignee &&
  one.dueDate === other.dueDate &&
  one.eventId === other.eventId &&
  one.status === other.status;

const notFound = () =>
  new AppError("NOT_FOUND", "We couldn’t find that task. It may have been deleted.");

/**
 * Every task of a wedding: unfinished ones by due date, with undated ones after them,
 * then finished ones with the latest change first.
 */
export async function getTasks(userId: ObjectId, weddingId: ObjectId): Promise<Task[]> {
  const access = await requirePermission(userId, weddingId, "tasks");
  const [records, eventIds] = await Promise.all([
    tasks().find({ weddingId: access.weddingId }).sort({ createdAt: 1 }).toArray(),
    listEventIds(access.weddingId),
  ]);
  const unfinished = records
    .filter((record) => record.status !== "done")
    .sort((a, b) => (a.dueDate ?? "9999-99-99").localeCompare(b.dueDate ?? "9999-99-99"));
  const finished = records
    .filter((record) => record.status === "done")
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  return [...unfinished, ...finished].map((record) => toTask(record, eventIds));
}

export type TaskSummary = {
  left: number;
  overdue: number;
  /** The next few to do, the most urgent first. */
  next: Task[];
  hasTasks: boolean;
};

/** The figures for the dashboard. */
export async function getTaskSummary(
  userId: ObjectId,
  weddingId: ObjectId,
  now = new Date(),
): Promise<TaskSummary> {
  const all = await getTasks(userId, weddingId);
  const { timeZone } = await readSharedDetails(weddingId);
  const today = todayIn(timeZone, now);
  const unfinished = all.filter((task) => task.status !== "done");
  return {
    left: unfinished.length,
    overdue: unfinished.filter((task) => groupOf(task, today) === "overdue").length,
    next: unfinished.slice(0, 3),
    hasTasks: all.length > 0,
  };
}

export async function getTask(
  userId: ObjectId,
  weddingId: ObjectId,
  taskId: ObjectId,
): Promise<Task> {
  const access = await requirePermission(userId, weddingId, "tasks");
  return readTask(access.weddingId, taskId);
}

async function readTask(
  weddingId: ObjectId,
  taskId: ObjectId,
  transaction?: ClientSession,
): Promise<Task> {
  const record = await tasks().findOne(
    { _id: taskId, weddingId },
    { session: transaction },
  );
  if (!record) throw notFound();
  return toTask(record, await listEventIds(weddingId, transaction));
}

export async function createTask(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<{ taskId: string }> {
  const access = await requirePermission(userId, weddingId, "tasks");
  // Chosen by the browser, so sending the same form again can't add a second task.
  const { taskId } = parseInput(z.object({ taskId: objectId }), input);
  const { timeZone } = await readSharedDetails(access.weddingId);
  const details = parseInput(taskDetails(upcomingDay(timeZone)), input);
  await checkEvent(access.weddingId, details.eventId);
  const fields = await toFields(access.weddingId, taskId, details);
  const now = new Date();
  try {
    await tasks().insertOne({
      _id: taskId,
      weddingId: access.weddingId,
      ...fields,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    const saved = await tasks().findOne({ _id: taskId, weddingId: access.weddingId });
    if (!saved) {
      throw new AppError("CONFLICT", "We couldn’t add the task. Please try again.");
    }
    if (!isSame(toDetails(saved), toDetails(fields))) {
      throw new AppError(
        "INVALID_INPUT",
        "This task was already added. To change it, close this and open it from the list.",
      );
    }
  }
  return { taskId: taskId.toHexString() };
}

/** A name whose spelling was corrected on other tasks too. */
export type Respelled = { name: string; otherTasks: number };

/**
 * Saves a task's details. `opened` holds the ones the form started from. If someone else
 * has changed them since, nothing is saved and this throws `CONFLICT`.
 *
 * Spelling a name in another way corrects it on the wedding's other tasks as well.
 */
export async function updateTask(
  userId: ObjectId,
  weddingId: ObjectId,
  taskId: ObjectId,
  input: unknown,
): Promise<{ respelled: Respelled | null }> {
  const access = await requirePermission(userId, weddingId, "tasks");
  const { opened } = parseInput(openedTask, input);
  const { timeZone } = await readSharedDetails(access.weddingId);
  // A date that has passed can stay, so the rest of an overdue task can still change.
  const details = parseInput(taskDetails(upcomingDay(timeZone, opened.dueDate)), input);
  const typed = details.assignee;
  const member = typed ? await findMember(access.weddingId, typed) : null;
  const isRespelled =
    !member && typed !== opened.assignee && isSameName(typed, opened.assignee);

  return withTransaction(async (transaction) => {
    const saved = await readTask(access.weddingId, taskId, transaction);
    let name = typed;
    if (typed && !member && !isRespelled) {
      name = isSameName(typed, saved.assignee)
        ? saved.assignee
        : await spellAsBefore(access.weddingId, taskId, typed, transaction);
    }
    const assignee = member ?? (name ? { userId: null, name } : null);
    const fields = { ...details, assignee };
    // Also when the same form arrives twice.
    if (isSame(saved, toDetails(fields))) return { respelled: null };

    // Someone may have corrected this name from another task while the form was open.
    // That is no change to this task, unless this form spells the name anew as well.
    const isCorrected =
      isSameName(saved.assignee, opened.assignee) &&
      (!isRespelled || saved.assignee === typed);
    const before = {
      ...opened,
      assignee: isCorrected ? saved.assignee : opened.assignee,
      // The same new status isn't a conflict, such as a tick whose reply got lost.
      status: saved.status === details.status ? saved.status : opened.status,
    };
    if (!isSame(saved, before)) {
      throw new AppError(
        "CONFLICT",
        "Someone else changed this task. Nothing was saved.",
      );
    }
    await checkEvent(access.weddingId, details.eventId, transaction);
    await tasks().updateOne(
      { _id: taskId, weddingId: access.weddingId },
      { $set: { ...fields, updatedAt: new Date() } },
      { session: transaction },
    );
    if (!isRespelled || !typed) return { respelled: null };
    const otherTasks = await respell(access.weddingId, taskId, typed, transaction);
    return { respelled: otherTasks > 0 ? { name: typed, otherTasks } : null };
  });
}

/** For the tick box. `opened` is the status that the person saw. */
export async function setTaskStatus(
  userId: ObjectId,
  weddingId: ObjectId,
  taskId: ObjectId,
  input: unknown,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "tasks");
  const wanted = parseInput(z.object({ status, opened: status }), input);
  const { matchedCount } = await tasks().updateOne(
    { _id: taskId, weddingId: access.weddingId, status: wanted.opened },
    { $set: { status: wanted.status, updatedAt: new Date() } },
  );
  if (matchedCount > 0) return;
  const saved = await readTask(access.weddingId, taskId);
  if (saved.status !== wanted.status) {
    throw new AppError(
      "CONFLICT",
      "Someone else changed this task, so nothing was saved. The list shows their version.",
    );
  }
}

export async function deleteTask(
  userId: ObjectId,
  weddingId: ObjectId,
  taskId: ObjectId,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "tasks");
  await tasks().deleteOne({ _id: taskId, weddingId: access.weddingId });
}

/**
 * Adds the chosen ready-made tasks to a wedding that has none. Their IDs always come out
 * the same, so a second try, or two people at the same moment, can't add one twice.
 */
export async function addStarterTasks(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "tasks");
  const { chosen } = parseInput(
    z.object({
      chosen: z.array(z.enum(STARTER_KEYS)).min(1, "Tick at least one task"),
    }),
    input,
  );
  const keys = STARTER_KEYS.filter((key) => chosen.includes(key));
  const ids = keys.map((key) => starterId(access.weddingId, key));
  const now = Date.now();

  const add = async (transaction: ClientSession) => {
    const saved = await tasks()
      .find(
        { weddingId: access.weddingId },
        { projection: { _id: 1 }, session: transaction },
      )
      .toArray();
    if (saved.length > 0) {
      const savedIds = new Set(saved.map(({ _id }) => _id.toHexString()));
      if (ids.every((id) => savedIds.has(id.toHexString()))) return;
      throw new AppError(
        "CONFLICT",
        "Your list already has tasks, so the ready-made ones weren’t added.",
      );
    }
    await tasks().insertMany(
      keys.map((key, index) => {
        const createdAt = new Date(now + index); // keeps them in this order
        return {
          _id: ids[index]!,
          weddingId: access.weddingId,
          title: STARTER_TASKS[key],
          assignee: null,
          dueDate: null,
          eventId: null,
          status: "todo" as const,
          createdAt,
          updatedAt: createdAt,
        };
      }),
      { session: transaction },
    );
  };

  try {
    await withTransaction(add);
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    await withTransaction(add); // someone else added them just now
  }
}

const starterId = (weddingId: ObjectId, key: StarterTask) =>
  new ObjectId(
    createHash("sha256")
      .update(`${weddingId.toHexString()}:${key}`)
      .digest("hex")
      .slice(0, 24),
  );

const isDuplicate = (error: unknown) =>
  error instanceof MongoServerError && error.code === 11000;

/** A task can only be linked to an event of its own wedding. */
async function checkEvent(
  weddingId: ObjectId,
  eventId: ObjectId | null,
  transaction?: ClientSession,
): Promise<void> {
  if (!eventId) return;
  if ((await listEventIds(weddingId, transaction)).has(eventId.toHexString())) return;
  const message = "That event isn’t there any more. Choose another one, or None";
  throw new AppError("INVALID_INPUT", message, { eventId: message });
}

type Fields = Pick<TaskRecord, "title" | "assignee" | "dueDate" | "eventId" | "status">;

/** Who a new task is for. */
async function toFields(
  weddingId: ObjectId,
  taskId: ObjectId,
  { assignee: name, ...details }: Omit<Fields, "assignee"> & { assignee: string | null },
): Promise<Fields> {
  if (!name) return { ...details, assignee: null };
  const member = await findMember(weddingId, name);
  if (member) return { ...details, assignee: member };
  const spelling = await spellAsBefore(weddingId, taskId, name);
  return { ...details, assignee: { userId: null, name: spelling } };
}

const isSameName = (one: string | null, other: string | null) =>
  one !== null && other !== null && nameKey(one) === nameKey(other);

/** The team member with this name. Two with one name can't be told apart: neither. */
async function findMember(weddingId: ObjectId, name: string): Promise<Member | null> {
  const sameName = (await listMembers(weddingId)).filter((member) =>
    isSameName(member.name, name),
  );
  return sameName.length === 1 ? sameName[0]! : null;
}

/** The names on the wedding's other tasks that differ only in spelling. Oldest first. */
async function findSpellings(
  weddingId: ObjectId,
  taskId: ObjectId,
  name: string,
  transaction?: ClientSession,
): Promise<string[]> {
  const others = await tasks()
    .find(
      { weddingId, _id: { $ne: taskId }, assignee: { $ne: null } },
      { projection: { assignee: 1 }, sort: { createdAt: 1 }, session: transaction },
    )
    .toArray();
  return others
    .map(({ assignee }) => assignee!.name)
    .filter((spelling) => isSameName(spelling, name));
}

/**
 * For a name that is new to a task: the spelling it has on the oldest other one. So one
 * person doesn't show up as both "Ravi" and "ravi".
 */
async function spellAsBefore(
  weddingId: ObjectId,
  taskId: ObjectId,
  name: string,
  transaction?: ClientSession,
): Promise<string> {
  const [first] = await findSpellings(weddingId, taskId, name, transaction);
  return first ?? name;
}

/**
 * Corrects a typed name on the other tasks, and returns how many. Their `updatedAt` stays,
 * because it puts finished tasks in order. Members keep the name their account has.
 */
async function respell(
  weddingId: ObjectId,
  taskId: ObjectId,
  name: string,
  transaction: ClientSession,
): Promise<number> {
  const spellings = await findSpellings(weddingId, taskId, name, transaction);
  const { modifiedCount } = await tasks().updateMany(
    {
      weddingId,
      _id: { $ne: taskId },
      "assignee.userId": null,
      "assignee.name": { $in: spellings },
    },
    { $set: { "assignee.name": name } },
    { session: transaction },
  );
  return modifiedCount;
}

const toDetails = ({ title, assignee, dueDate, eventId, status }: Fields) => ({
  title,
  assignee: assignee?.name ?? null,
  dueDate,
  eventId: eventId?.toHexString() ?? null,
  status,
});

/** An event deleted at the same moment as a save can leave its ID behind. Hide it. */
function toTask(record: WithId<TaskRecord>, eventIds: Set<string>): Task {
  const details = toDetails(record);
  const hasEvent = details.eventId !== null && eventIds.has(details.eventId);
  return {
    ...details,
    eventId: hasEvent ? details.eventId : null,
    id: record._id.toHexString(),
  };
}
