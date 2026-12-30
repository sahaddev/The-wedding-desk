import { formatShortDay } from "@/lib/dates";

export const STATUS_NAMES = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
} as const;

export type TaskStatus = keyof typeof STATUS_NAMES;

export const TASK_STATUSES = Object.keys(STATUS_NAMES) as [TaskStatus, ...TaskStatus[]];

/** What the task form asks. */
export type TaskDetails = {
  title: string;
  /** A team member's name, or any other name, such as an uncle's. */
  assignee: string | null;
  dueDate: string | null;
  eventId: string | null;
  status: TaskStatus;
};

export type Task = TaskDetails & { id: string };

/** The ready-made tasks, in the order they are offered. The keys are saved nowhere. */
export const STARTER_TASKS = {
  venue: "Book the venue",
  caterer: "Book the caterer",
  photographer: "Book the photographer",
  decorator: "Book the decorator",
  muhurtham: "Fix the muhurtham",
  guests: "Make the guest list",
  invitations: "Send the invitations",
  outfits: "Buy the wedding outfits",
  jewellery: "Buy the jewellery",
  artists: "Book mehndi and makeup artists",
  travel: "Arrange guest stay and travel",
  sangeet: "Plan the Sangeet performances",
} as const;

export type StarterTask = keyof typeof STARTER_TASKS;

export const STARTER_KEYS = Object.keys(STARTER_TASKS) as [StarterTask, ...StarterTask[]];

/** Two spellings of a name that differ only in capitals or spaces are one person. */
export const nameKey = (name: string) =>
  name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const SOON_IN_DAYS = 14;
const daysBetween = (from: string, to: string) =>
  (Date.parse(to) - Date.parse(from)) / DAY_IN_MS;

export type TaskGroup = "overdue" | "soon" | "later" | "undated" | "done";

/** Where a task belongs in the list. `today` is the day where the wedding is. */
export function groupOf(
  { status, dueDate }: Pick<Task, "status" | "dueDate">,
  today: string,
): TaskGroup {
  if (status === "done") return "done";
  if (!dueDate) return "undated";
  const days = daysBetween(today, dueDate);
  if (days < 0) return "overdue";
  return days <= SOON_IN_DAYS ? "soon" : "later";
}

/** `28 Dec`, with the year when the day is more than half a year away. */
export function formatDueDay(day: string, today: string): string {
  const [month, date] = formatShortDay(day);
  const isFar = Math.abs(daysBetween(today, day)) > 183;
  return `${date} ${month}${isFar ? ` ${day.slice(0, 4)}` : ""}`;
}
