"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { SaveErrorBanner } from "@/app/(auth)/form-parts";
import { cardClass } from "@/app/_home/ui";
import type { Respelled } from "@/modules/tasks/tasks";
import {
  formatDueDay,
  groupOf,
  nameKey,
  STATUS_NAMES,
  type Task,
  TASK_STATUSES,
  type TaskGroup,
  type TaskStatus,
} from "@/modules/tasks/types";
import { Icon } from "../icons";
import { Notice } from "../notice";
import type { EventChoice } from "./details";
import { Initial } from "./initial";
import { StarterTasks } from "./starter-tasks";
import { TaskPanel } from "./task-panel";
import { TickBox, useTicks } from "./tick-box";

const GROUPS: [group: TaskGroup, title: string][] = [
  ["overdue", "Overdue"],
  ["soon", "Due soon"],
  ["later", "Later"],
  ["undated", "No due date"],
  ["done", "Done"],
];

const NO_ONE = " "; // no name can be only a space

type Props = {
  weddingId: string;
  tasks: Task[];
  team: string[];
  events: EventChoice[];
  /** Where the wedding is. */
  today: string;
};

/** The task list, with its filters and the panel that adds or edits a task. */
export function TaskBoard({ weddingId, tasks, team, events, today }: Props) {
  const { shown, tick, findOutcome, error, setError } = useTicks(weddingId, tasks);
  const [startsEmpty, setStartsEmpty] = useState(false);
  const [person, setPerson] = useState("");
  const [status, setStatus] = useState<TaskStatus | null>(null);
  const [news, setNews] = useState("");
  const [respelled, setRespelled] = useState<Respelled | null>(null);
  const tickedId = useRef<string>(null);

  const tasksPage = `/weddings/${weddingId}/tasks`;
  const panel = usePanel(tasksPage, shown, findOutcome);

  // A ticked task moves to another group, which would otherwise drop the keyboard.
  useEffect(() => {
    if (!tickedId.current) return;
    document.getElementById(`tick-${tickedId.current}`)?.focus({ preventScroll: true });
    tickedId.current = null;
  });

  const people = new Map<string, string>();
  for (const { assignee } of shown) {
    if (assignee && !people.has(nameKey(assignee))) {
      people.set(nameKey(assignee), assignee);
    }
  }
  const hasUnassigned = shown.some(({ assignee }) => !assignee);
  // The last task of the chosen person can go. The filter then has nobody to show.
  const chosenPerson =
    people.has(person) || (person === NO_ONE && hasUnassigned) ? person : "";
  const matching = shown.filter(
    (task) =>
      (!status || task.status === status) &&
      (!chosenPerson ||
        (task.assignee ? nameKey(task.assignee) : NO_ONE) === chosenPerson),
  );

  const unfinished = shown.filter((task) => task.status !== "done");
  const overdue = unfinished.filter((task) => groupOf(task, today) === "overdue").length;
  const isEmpty = tasks.length === 0;
  const showsStarters = isEmpty && !startsEmpty;
  const teamKeys = new Set(team.map(nameKey));

  function clearFilters() {
    setPerson("");
    setStatus(null);
  }

  const addButton = (
    <Link
      href={`${tasksPage}?task=new`}
      prefetch={false}
      onClick={(event) => panel.open(event, "new")}
      className="bg-main text-card hover:bg-heading flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[15px] leading-5 font-semibold tracking-[0.01em] transition active:scale-[0.98]"
    >
      <Icon name="add" className="size-4.5" />
      Add task
    </Link>
  );

  return (
    <>
      <div className="flex items-start justify-between gap-5">
        <div>
          <h1 className="text-heading font-serif text-[32px] leading-10 lg:text-[44px] lg:leading-[52px]">
            Tasks
          </h1>
          {!isEmpty && (
            <p className="text-muted mt-1">
              {unfinished.length === 0
                ? "Everything is done"
                : `${unfinished.length} left${overdue > 0 ? `, ${overdue} overdue` : ""}`}
            </p>
          )}
        </div>
        {!showsStarters && <div className="max-md:hidden">{addButton}</div>}
      </div>
      <p role="status" className="sr-only">
        {news}
      </p>

      {(error || panel.isMissing) && (
        <div className="mt-5 -mb-2">
          <SaveErrorBanner
            error={
              error ?? {
                code: "NOT_FOUND",
                message: "We couldn’t find that task. It may have been deleted.",
              }
            }
          />
        </div>
      )}

      {respelled && (
        <div className="mt-5">
          <Notice onClose={() => setRespelled(null)}>
            <p className="wrap-anywhere">
              <strong className="text-heading font-semibold">
                The name is now spelled “{respelled.name}”
              </strong>{" "}
              on {respelled.otherTasks} other{" "}
              {respelled.otherTasks === 1 ? "task" : "tasks"} too.
            </p>
          </Notice>
        </div>
      )}

      {showsStarters && (
        <StarterTasks
          weddingId={weddingId}
          onError={setError}
          onStartEmpty={() => setStartsEmpty(true)}
        />
      )}
      {isEmpty && startsEmpty && (
        <Nothing title="Your list is empty" text="Add the first thing that needs doing.">
          <TextButton onClick={() => setStartsEmpty(false)}>
            See the usual wedding tasks
          </TextButton>
        </Nothing>
      )}

      {!isEmpty && (
        <>
          <div className="mt-6 flex items-center gap-2.5 max-md:-mr-4 md:justify-between lg:mt-8">
            <div className="relative shrink-0">
              <select
                aria-label="Show tasks for"
                value={chosenPerson}
                onChange={(event) => setPerson(event.target.value)}
                className="bg-card border-line text-body hover:border-heading focus-visible:outline-main h-11 max-w-36 appearance-none truncate rounded-lg border pr-9 pl-3.5 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 md:max-w-60"
              >
                <option value="">Everyone</option>
                {[...people]
                  .sort(([, a], [, b]) => a.localeCompare(b))
                  .map(([key, name]) => (
                    <option key={key} value={key}>
                      {name}
                    </option>
                  ))}
                {hasUnassigned && <option value={NO_ONE}>No one yet</option>}
              </select>
              <Icon
                name="down"
                className="text-muted pointer-events-none absolute inset-y-0 right-3 my-auto size-4"
              />
            </div>
            <div
              role="group"
              aria-label="Show tasks by status"
              className="-my-1 flex gap-2 overflow-x-auto py-1 [scrollbar-width:none] max-md:pr-4 max-md:pl-1"
            >
              {[null, ...TASK_STATUSES].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={value === status}
                  onClick={() => setStatus(value)}
                  className={`focus-visible:outline-main h-11 shrink-0 rounded-full border px-4 text-[15px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-3 ${value === status ? "bg-main border-main text-card focus-visible:outline-card" : "bg-card border-line text-muted hover:border-main/50"}`}
                >
                  {value ? STATUS_NAMES[value] : "All"}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-7 space-y-7 lg:space-y-9">
            {GROUPS.map(([group, title]) => {
              const inGroup = matching.filter((task) => groupOf(task, today) === group);
              if (inGroup.length === 0) return null;
              return (
                <section key={group} aria-labelledby={`group-${group}`}>
                  <h2
                    id={`group-${group}`}
                    className={`text-lg font-semibold ${group === "overdue" ? "text-error" : group === "done" ? "text-muted" : "text-heading"}`}
                  >
                    {title}
                  </h2>
                  <ul className="mt-3 space-y-2.5">
                    {inGroup.map((task) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        today={today}
                        eventName={events.find(({ id }) => id === task.eventId)?.name}
                        isTeam={
                          task.assignee !== null && teamKeys.has(nameKey(task.assignee))
                        }
                        href={`${tasksPage}?task=${task.id}`}
                        onOpen={(event) => panel.open(event, task.id)}
                        onTick={() => {
                          tickedId.current = task.id;
                          setNews(
                            `${task.title}: ${task.status === "done" ? "not done" : "done"}`,
                          );
                          tick(task);
                        }}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
          {matching.length === 0 && (
            <Nothing title="No tasks match" text="Try another person or status.">
              <TextButton onClick={clearFilters}>Clear filters</TextButton>
            </Nothing>
          )}
        </>
      )}

      {!showsStarters && (
        <div className="bg-page sticky bottom-0 z-5 mt-8 py-3 md:hidden">{addButton}</div>
      )}

      {panel.asked && !panel.isMissing && (
        <TaskPanel
          key={panel.asked}
          weddingId={weddingId}
          saved={panel.task}
          tickOutcome={panel.tickOutcome}
          team={team}
          usedBefore={[...people].flatMap(([key, name]) =>
            teamKeys.has(key) ? [] : [name],
          )}
          events={events}
          today={today}
          tasksPage={tasksPage}
          onClose={panel.close}
          onDone={(message, corrected = null) => {
            setNews(message);
            setRespelled(corrected);
            setError(null);
            // A new task must not be hidden by a filter chosen earlier.
            if (!panel.task) clearFilters();
            panel.finish();
          }}
        />
      )}
    </>
  );
}

/**
 * The page's address says which task is open, so the Back button closes the panel. The
 * task stays as it was when the panel opened, even if someone deletes it meanwhile.
 * `shown` has the ticks that are still being saved, so the panel agrees with the list.
 */
function usePanel(
  tasksPage: string,
  shown: Task[],
  findOutcome: (task: Task) => Promise<TaskStatus> | null,
) {
  const asked = useSearchParams().get("task");
  const find = () => {
    const task = shown.find(({ id }) => id === asked);
    return { asked, task, tickOutcome: task ? findOutcome(task) : null };
  };
  const [current, setCurrent] = useState(find);
  if (current.asked !== asked) setCurrent(find());
  const openedHere = useRef(false);

  const finish = () => {
    openedHere.current = false;
    window.history.replaceState(null, "", tasksPage);
  };
  return {
    ...current,
    isMissing: asked !== null && asked !== "new" && !current.task,
    open(event: MouseEvent, id: string) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openedHere.current = true;
      window.history.pushState(null, "", `${tasksPage}?task=${id}`);
    },
    /** Closes it without a change. */
    close() {
      if (!openedHere.current) return finish();
      openedHere.current = false;
      window.history.back();
    },
    finish,
  };
}

function TaskRow({
  task,
  today,
  eventName,
  isTeam,
  href,
  onOpen,
  onTick,
}: {
  task: Task;
  today: string;
  eventName?: string;
  isTeam: boolean;
  href: string;
  onOpen: (event: MouseEvent) => void;
  onTick: () => void;
}) {
  const { title, assignee, dueDate, status } = task;
  const isDone = status === "done";
  const isOverdue = groupOf(task, today) === "overdue";
  const due = dueDate && formatDueDay(dueDate, today);
  const dueClass = isOverdue ? "text-error font-medium" : "text-muted";
  return (
    <li
      className={`${cardClass} hover:border-heading relative flex items-start gap-4 px-4 py-4 transition-colors md:items-center md:px-5`}
    >
      <span className="max-md:mt-0.5">
        <TickBox task={task} onTick={onTick} />
      </span>
      <div className="min-w-0 flex-1 md:flex md:flex-wrap md:items-center md:gap-x-3 md:gap-y-1">
        <Link
          href={href}
          prefetch={false}
          onClick={onOpen}
          className={`focus-visible:after:outline-main leading-6 wrap-anywhere outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 ${isDone ? "text-placeholder line-through" : "text-body"}`}
        >
          {title}
        </Link>
        {eventName && (
          <span className="bg-section border-line text-muted max-w-60 truncate rounded-full border px-2.5 text-sm leading-6 max-md:hidden">
            {eventName}
          </span>
        )}
        <p className="text-muted mt-1.5 flex flex-wrap items-center gap-y-1 text-[15px] leading-6 md:hidden">
          <Part>
            <Person name={assignee} isTeam={isTeam} />
          </Part>
          {due && (
            <Part>
              <span className={dueClass}>{due}</span>
            </Part>
          )}
          {!isDone && (
            <Part>
              <span className={status === "in_progress" ? "text-bronze font-medium" : ""}>
                {STATUS_NAMES[status]}
              </span>
            </Part>
          )}
          {eventName && <Part>{eventName}</Part>}
        </p>
      </div>
      <span className="text-muted w-36 shrink-0 text-[15px] leading-5 max-md:hidden lg:w-40">
        <Person name={assignee} isTeam={isTeam} />
      </span>
      <span
        className={`w-24 shrink-0 text-right text-[15px] whitespace-nowrap max-md:hidden ${dueClass}`}
      >
        {due ?? (
          <>
            <span aria-hidden>–</span>
            <span className="sr-only">No due date</span>
          </>
        )}
      </span>
      <span
        className={`w-26 shrink-0 rounded-full py-1 text-center text-sm font-medium whitespace-nowrap max-md:hidden ${status === "in_progress" ? "bg-mint-light/70 text-heading" : isDone ? "bg-chip text-muted" : "bg-section text-muted"}`}
      >
        {STATUS_NAMES[status]}
      </span>
    </li>
  );
}

/** One fact in a phone's second line, with a dot after all but the last. */
function Part({ children }: { children: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center wrap-anywhere after:mx-2 after:content-['•'] last:after:hidden">
      {children}
    </span>
  );
}

function Person({ name, isTeam }: { name: string | null; isTeam: boolean }) {
  if (!name) return <span className="text-placeholder">No one yet</span>;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Initial name={name} isTeam={isTeam} />
      <span className="line-clamp-2 min-w-0 wrap-anywhere">{name}</span>
    </span>
  );
}

function Nothing({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`${cardClass} mx-auto mt-10 flex max-w-128 flex-col items-center px-6 py-10 text-center`}
    >
      <span className="border-line bg-section text-main flex h-20 w-16 items-center justify-center rounded-t-full border">
        <Icon name="tasks" className="size-6" />
      </span>
      <h2 className="text-heading mt-5 font-serif text-2xl leading-8">{title}</h2>
      <p className="text-muted mt-1.5">{text}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function TextButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-main hover:text-heading decoration-gold px-2 py-2.5 text-[15px] font-semibold underline underline-offset-4"
    >
      {children}
    </button>
  );
}
