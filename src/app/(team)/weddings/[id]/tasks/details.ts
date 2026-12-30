import { formatDay } from "@/lib/dates";
import { hasVisibleText } from "@/lib/visible-text";
import { STATUS_NAMES, type TaskDetails, type TaskStatus } from "@/modules/tasks/types";
import { readField } from "../../answers";

/** An event that a task can be linked to. */
export type EventChoice = { id: string; name: string };

/** Every detail on the task form, in the order it asks for them. */
export const LABELS: Record<keyof TaskDetails, string> = {
  title: "Task",
  assignee: "Who’s doing it",
  dueDate: "Due date",
  eventId: "Event",
  status: "Status",
};

export const DETAIL_NAMES = Object.keys(LABELS) as (keyof TaskDetails)[];

export const EMPTY_TASK: TaskDetails = {
  title: "",
  assignee: null,
  dueDate: null,
  eventId: null,
  status: "todo",
};

export function readTaskDetails(form: HTMLFormElement): TaskDetails {
  const optional = (name: keyof TaskDetails) => {
    const value = readField(form, name);
    return hasVisibleText(value) ? value : null;
  };
  return {
    title: readField(form, "title"),
    assignee: optional("assignee"),
    dueDate: optional("dueDate"),
    eventId: optional("eventId"),
    status: readField(form, "status") as TaskStatus,
  };
}

/** What someone did to a detail, like "entered 5 January 2027" or "cleared it". */
export function spellOut(
  name: keyof TaskDetails,
  details: TaskDetails,
  events: EventChoice[],
): string {
  const value = details[name];
  if (value === null) return "cleared it";
  if (name === "dueDate") return `entered ${formatDay(value)}`;
  if (name === "status") return `chose “${STATUS_NAMES[details.status]}”`;
  if (name === "eventId") {
    const event = events.find(({ id }) => id === value);
    return event ? `chose “${event.name}”` : "chose another event";
  }
  return `entered “${value}”`;
}
