"use client";

import { startTransition, useOptimistic, useRef, useState } from "react";
import type { ActionError } from "@/lib/result";
import type { Task, TaskStatus } from "@/modules/tasks/types";
import { send } from "../../send";
import { setTaskStatusAction } from "./actions";

/** The round box that marks a task done. */
export function TickBox({ task, onTick }: { task: Task; onTick: (task: Task) => void }) {
  return (
    <span className="relative z-1 -m-3 flex size-11 shrink-0 items-center justify-center">
      <input
        id={`tick-${task.id}`}
        type="checkbox"
        checked={task.status === "done"}
        onChange={() => onTick(task)}
        aria-label={`Done: ${task.title}`}
        className="peer absolute inset-0 cursor-pointer appearance-none rounded-full outline-none"
      />
      <span
        aria-hidden
        className="border-placeholder peer-hover:border-main peer-checked:bg-main peer-checked:border-main peer-focus-visible:outline-main text-card pointer-events-none flex size-5 items-center justify-center rounded-full border-[1.5px] transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2"
      >
        {task.status === "done" && (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-3"
          >
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
    </span>
  );
}

/** Ticks tasks straight away, and puts them back if saving fails. */
export function useTicks(weddingId: string, tasks: Task[]) {
  const [error, setError] = useState<ActionError | null>(null);
  const [shown, show] = useOptimistic(
    tasks,
    (current, changed: { id: string; status: TaskStatus }) =>
      current.map((task) => (task.id === changed.id ? { ...task, ...changed } : task)),
  );
  // So unticking a task that was ticked by mistake doesn't lose "In progress".
  const before = useRef(new Map<string, TaskStatus>());
  // Each task's status after its last tick was saved or refused.
  const [outcomes] = useState(() => new Map<string, Promise<TaskStatus>>());

  function tick({ id, status: opened }: Task) {
    const status = opened === "done" ? (before.current.get(id) ?? "todo") : "done";
    if (status === "done") before.current.set(id, opened);
    setError(null);
    startTransition(async () => {
      show({ id, status });
      const saving = send(() => setTaskStatusAction(weddingId, id, { status, opened }));
      outcomes.set(
        id,
        saving.then(({ ok }) => (ok ? status : opened)),
      );
      const result = await saving;
      if (!result.ok) startTransition(() => setError(result.error));
    });
  }

  /** For a task shown with a tick that the list from the server doesn't have yet. */
  function findOutcome({ id, status }: Task): Promise<TaskStatus> | null {
    const saved = tasks.find((task) => task.id === id);
    return saved && saved.status !== status ? (outcomes.get(id) ?? null) : null;
  }

  return { shown, tick, findOutcome, error, setError };
}
