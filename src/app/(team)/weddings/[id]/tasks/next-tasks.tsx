"use client";

import Link from "next/link";
import { SaveErrorBanner } from "@/app/(auth)/form-parts";
import { formatDueDay, groupOf, type Task } from "@/modules/tasks/types";
import { TickBox, useTicks } from "./tick-box";

/** The dashboard's few most urgent tasks. A ticked one makes room for the next. */
export function NextTasks({
  weddingId,
  tasks,
  today,
}: {
  weddingId: string;
  tasks: Task[];
  today: string;
}) {
  const { shown, tick, error } = useTicks(weddingId, tasks);
  return (
    <>
      {error && (
        <div className="mt-4 -mb-4">
          <SaveErrorBanner error={error} />
        </div>
      )}
      <ul className="divide-line/60 mt-3 divide-y">
        {shown.map((task) => {
          const isOverdue = groupOf(task, today) === "overdue";
          return (
            <li key={task.id} className="flex items-center gap-4 py-4">
              <TickBox task={task} onTick={tick} />
              <Link
                href={`/weddings/${weddingId}/tasks?task=${task.id}`}
                prefetch={false}
                className="group flex min-w-0 flex-1 items-center justify-between gap-4"
              >
                <span className="min-w-0">
                  <span
                    className={`block text-lg leading-7 font-semibold wrap-anywhere group-hover:underline ${task.status === "done" ? "text-placeholder line-through" : "text-heading"}`}
                  >
                    {task.title}
                  </span>
                  <span
                    className={`block text-[15px] leading-6 wrap-anywhere ${task.assignee ? "text-muted" : "text-placeholder"}`}
                  >
                    {task.assignee ?? "No one yet"}
                  </span>
                </span>
                {task.dueDate && (
                  <span
                    className={`flex shrink-0 items-center gap-x-3 gap-y-1 text-[15px] whitespace-nowrap max-sm:flex-col-reverse max-sm:items-end ${isOverdue ? "text-error-deep font-medium" : "text-muted"}`}
                  >
                    {isOverdue && (
                      <span className="bg-error-light/70 rounded-full px-2.5 text-sm leading-6">
                        Overdue
                      </span>
                    )}
                    {formatDueDay(task.dueDate, today)}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
