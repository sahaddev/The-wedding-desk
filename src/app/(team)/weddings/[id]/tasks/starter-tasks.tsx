"use client";

import { useState, useTransition } from "react";
import { cardClass } from "@/app/_home/ui";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError } from "@/lib/result";
import { STARTER_KEYS, STARTER_TASKS, type StarterTask } from "@/modules/tasks/types";
import { send } from "../../send";
import { addStarterTasksAction } from "./actions";

/** Offers the ready-made tasks to a wedding that has none. */
export function StarterTasks({
  weddingId,
  onError,
  onStartEmpty,
}: {
  weddingId: string;
  /** Shown by the page, because a refusal can also replace this with the list. */
  onError: (error: ActionError | null) => void;
  onStartEmpty: () => void;
}) {
  const [chosen, setChosen] = useState<ReadonlySet<StarterTask>>(new Set(STARTER_KEYS));
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const count = chosen.size;

  function toggle(key: StarterTask) {
    const next = new Set(chosen);
    if (!next.delete(key)) next.add(key);
    setChosen(next);
  }

  function add() {
    if (!mayStart()) return;
    onError(null);
    startTransition(async () => {
      const result = await send(() =>
        addStarterTasksAction(weddingId, { chosen: [...chosen] }),
      );
      if (!result.ok) startTransition(() => onError(result.error));
    });
  }

  return (
    <section
      aria-labelledby="starter-title"
      className="md:bg-card md:border-line md:shadow-soft mx-auto mt-6 flex max-w-190 flex-col items-center pb-8 md:rounded-xl md:border md:px-12 md:py-10 lg:mt-8 short:mt-5 short:py-7"
    >
      <StarterArch />
      <h2
        id="starter-title"
        className="text-heading mt-6 text-center font-serif text-[28px] leading-9 text-balance md:text-[32px] md:leading-10 short:mt-4"
      >
        Start with the usual wedding tasks?
      </h2>
      <ul
        className={`${cardClass} divide-line/60 mt-6 w-full px-4 max-md:divide-y md:grid md:grid-cols-2 md:gap-x-8 md:rounded-none md:border-0 md:bg-transparent md:px-0 md:shadow-none short:mt-4`}
      >
        {STARTER_KEYS.map((key) => (
          <li key={key}>
            <label className="text-body flex min-h-13 cursor-pointer items-center gap-3.5 py-2 short:min-h-11">
              <input
                type="checkbox"
                checked={chosen.has(key)}
                onChange={() => toggle(key)}
                disabled={pending}
                className="accent-main size-5 shrink-0 cursor-pointer"
              />
              {STARTER_TASKS[key]}
            </label>
          </li>
        ))}
      </ul>
      <p className="text-muted mt-5 text-center text-[15px] leading-6 text-balance short:mt-3">
        Untick any you don&apos;t need. You can edit or delete them later.
      </p>
      <div className="mt-6 flex w-full flex-col justify-center gap-3 md:flex-row short:mt-4">
        <button
          type="button"
          onClick={add}
          disabled={pending || count === 0}
          className="bg-main text-card hover:bg-heading disabled:bg-chip disabled:text-placeholder rounded-xl px-7 py-3.5 text-[15px] leading-5 font-semibold transition active:scale-[0.99]"
        >
          {pending
            ? "Adding…"
            : count === 0
              ? "Tick a task to add"
              : `Add ${count} ${count === 1 ? "task" : "tasks"}`}
        </button>
        <button
          type="button"
          onClick={onStartEmpty}
          disabled={pending}
          className="text-heading md:border-line hover:border-heading rounded-xl px-7 py-3.5 text-[15px] leading-5 font-semibold transition max-md:hover:underline md:border"
        >
          Start with an empty list
        </button>
      </div>
    </section>
  );
}

function StarterArch() {
  return (
    <span aria-hidden className="border-line block border-b px-3">
      <span className="border-main flex h-20 w-16 items-end justify-center rounded-t-full border-[1.5px] border-b-0">
        <span className="border-bronze/70 relative h-16 w-11 rounded-t-full border border-b-0">
          <span className="border-bronze absolute top-3.5 left-1/2 size-2 -translate-x-1/2 rounded-full border" />
          <span className="bg-main absolute top-6.5 left-1/2 h-3.5 w-px -translate-x-1/2" />
        </span>
      </span>
    </span>
  );
}
