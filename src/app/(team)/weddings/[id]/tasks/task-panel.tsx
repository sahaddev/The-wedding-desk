"use client";

import Link from "next/link";
import {
  type MouseEvent,
  type Ref,
  type SubmitEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  Field,
  FieldError,
  FieldLabel,
  inputClass,
  SaveErrorBanner,
  SubmitButton,
  useFocusFirstError,
} from "@/app/(auth)/form-parts";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError } from "@/lib/result";
import type { Respelled } from "@/modules/tasks/tasks";
import {
  STATUS_NAMES,
  type Task,
  TASK_STATUSES,
  type TaskDetails,
  type TaskStatus,
} from "@/modules/tasks/types";
import { findMistakes } from "../../answers";
import { DateField, describedBy, type FieldProps } from "../../fields";
import { type Merge, mergeEdits } from "../../merge";
import { MergeBanner } from "../../merge-banner";
import { newId } from "../../new-id";
import type { Mistakes } from "../../new/step-fields";
import { QuestionDialog } from "../../question-dialog";
import { send } from "../../send";
import { UnsavedGuard, useUnfinished } from "../../unsaved-guard";
import { Icon } from "../icons";
import { useStillOpen } from "../use-still-open";
import {
  createTaskAction,
  deleteTaskAction,
  getLatestTaskAction,
  updateTaskAction,
} from "./actions";
import {
  DETAIL_NAMES,
  EMPTY_TASK,
  type EventChoice,
  LABELS,
  readTaskDetails,
  spellOut,
} from "./details";
import { PersonField } from "./person-field";

/** Adds a task, or edits the `saved` one. On phones it fills the screen. */
export function TaskPanel({
  weddingId,
  saved,
  tickOutcome,
  team,
  usedBefore,
  events,
  today,
  tasksPage,
  onClose,
  onDone,
}: {
  weddingId: string;
  saved?: Task;
  /** The status `saved` really has, if a tick was still being saved. */
  tickOutcome: Promise<TaskStatus> | null;
  team: string[];
  usedBefore: string[];
  events: EventChoice[];
  today: string;
  tasksPage: string;
  onClose: () => void;
  /** After a change is saved, if the panel is still open. The message is for screen readers. */
  onDone: (message: string, respelled?: Respelled | null) => void;
}) {
  // What the form started from. The server only saves over these details.
  const [opened, setOpened] = useState<TaskDetails>(saved ?? EMPTY_TASK);
  const [first] = useState(opened);
  const [typed, setTyped] = useState(opened);
  const [merge, setMerge] = useState<Merge<TaskDetails> | null>(null);
  const [mergeCount, setMergeCount] = useState(0);
  const [mistakes, setMistakes] = useState<Mistakes | null>(null);
  const [banner, setBanner] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const isStillOpen = useStillOpen();
  const [taskId] = useState(() => saved?.id ?? newId());
  const form = useFocusFirstError(mistakes);
  const panel = useRef<HTMLDialogElement>(null);
  const deleteQuestion = useRef<HTMLDialogElement>(null);
  const closeLink = useRef<HTMLAnchorElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const pressed = useRef<EventTarget>(null);
  const { isUnfinished, setIsUnfinished, handlers } = useUnfinished();

  const changed = DETAIL_NAMES.filter((name) => typed[name] !== opened[name]);
  const edited = new Set(saved ? changed : []);
  const hasChanges = changed.length > 0 || isUnfinished;
  const isNew = saved === undefined;
  const start = merge?.details ?? first;

  useEffect(() => {
    if (!panel.current?.open) panel.current?.showModal();
    // Opening it puts the keyboard on Close, which suits editing but not a new task.
    if (isNew) panel.current?.querySelector<HTMLInputElement>("[name=title]")?.focus();
  }, [isNew]);

  // A tick can fail after all. Its status then counts as a change that isn't saved yet.
  useEffect(() => {
    void tickOutcome?.then((status) => setOpened((now) => ({ ...now, status })));
  }, [tickOutcome]);

  useEffect(() => {
    if (banner || merge) message.current?.scrollIntoView({ block: "nearest" });
  }, [banner, merge]);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const details = readTaskDetails(event.currentTarget);
    const wrong = findMistakes(event.currentTarget, { title: details.title }, ["title"]);
    setBanner(null);
    setMistakes(wrong);
    if (wrong || !mayStart()) return;
    startTransition(async () => {
      const base =
        tickOutcome && !merge ? { ...opened, status: await tickOutcome } : opened;
      const result = await send<{ respelled: Respelled | null } | void>(() =>
        saved
          ? updateTaskAction(weddingId, saved.id, { ...details, opened: base })
          : createTaskAction(weddingId, { ...details, taskId }),
      );
      if (!isStillOpen()) return;
      if (result.ok) {
        return startTransition(() =>
          onDone(saved ? "Changes saved" : "Task added", result.data?.respelled),
        );
      }
      if (saved && result.error.code === "CONFLICT") {
        return showLatest(saved.id, base, details);
      }
      startTransition(() => showError(result.error));
    });
  }

  function showError(error: ActionError) {
    if (error.fields) setMistakes(error.fields);
    else setBanner(error);
  }

  /** Someone else saved first. Shows what they changed and keeps what was typed here. */
  async function showLatest(id: string, base: TaskDetails, details: TaskDetails) {
    const latest = await send(() => getLatestTaskAction(weddingId, id));
    startTransition(() => {
      if (!latest.ok) return showError(latest.error);
      const merged = mergeEdits(DETAIL_NAMES, base, details, latest.data);
      setMerge(merged);
      setTyped(merged.details);
      setOpened(latest.data);
      setMergeCount((count) => count + 1);
      setIsUnfinished(false);
    });
  }

  /** The guard stops this click first when there are unsaved changes, and asks. */
  function close(event: MouseEvent) {
    event.preventDefault();
    if (!pending) onClose();
  }

  const shared = (name: keyof TaskDetails) => ({
    name,
    label: LABELS[name],
    initial: start[name] ?? "",
    edited: edited.has(name),
    error: mistakes?.[name],
  });

  return (
    <>
      <dialog
        ref={panel}
        aria-labelledby="panel-title"
        onCancel={(event) => {
          event.preventDefault();
          closeLink.current?.click();
        }}
        // Browsers can close it without a chance to stop them, such as on a second Escape.
        onClose={() => {
          panel.current?.showModal();
          closeLink.current?.click();
        }}
        onPointerDown={({ target }) => (pressed.current = target)}
        onClick={({ target }) => {
          const isBackdrop = target === panel.current && pressed.current === target;
          if (isBackdrop) closeLink.current?.click();
        }}
        className="bg-page md:bg-card md:border-line backdrop:bg-body/35 m-0 ml-auto h-dvh max-h-none w-full max-w-none transition-transform duration-200 ease-out motion-reduce:transition-none md:w-120 md:border-l md:starting:translate-x-full"
      >
        <form
          ref={form}
          onSubmit={submit}
          onChange={({ currentTarget }) => setTyped(readTaskDetails(currentTarget))}
          {...handlers}
          noValidate
          className="flex h-full flex-col"
        >
          <div className="md:border-line/60 flex items-center justify-between gap-4 py-3 pr-2 pl-4 md:border-b md:py-5 md:pr-6 md:pl-8 short:py-3">
            <h2
              id="panel-title"
              className="text-heading font-serif text-[28px] leading-9 md:text-[32px] md:leading-10"
            >
              {saved ? "Edit task" : "Add a task"}
            </h2>
            <Link
              ref={closeLink}
              href={tasksPage}
              prefetch={false}
              aria-label="Close"
              onClick={close}
              className="text-muted hover:text-heading hover:bg-chip flex size-12 items-center justify-center rounded-lg transition-colors"
            >
              <Icon name="close" className="size-6" />
            </Link>
          </div>

          <div
            inert={pending}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 md:px-8 md:py-6 short:py-4"
          >
            <div key={mergeCount} className="space-y-5 short:space-y-4">
              <Field
                {...shared("title")}
                type="text"
                placeholder="What needs to be done?"
                autoComplete="off"
                required
              />
              <PersonField
                {...shared("assignee")}
                team={team}
                usedBefore={usedBefore}
                onPick={(assignee) => setTyped((now) => ({ ...now, assignee }))}
              />
              <DateField {...shared("dueDate")} today={today} optional />
              <EventField {...shared("eventId")} events={events} />
              <StatusField initial={start.status} edited={edited.has("status")} />
            </div>
            <div ref={message} className="mt-6 scroll-mb-6">
              {banner && <SaveErrorBanner error={banner} />}
              {!banner && merge && (
                <MergeBanner
                  key={mergeCount}
                  merge={merge}
                  subject="task"
                  labels={LABELS}
                  spellOut={(name, details) => spellOut(name, details, events)}
                />
              )}
            </div>
          </div>

          <div className="md:border-line/60 flex gap-3 px-4 pt-2 pb-4 max-md:flex-col-reverse md:items-center md:border-t md:px-8 md:py-5 short:py-3">
            {saved ? (
              <button
                type="button"
                aria-haspopup="dialog"
                disabled={pending}
                onClick={() => deleteQuestion.current?.showModal()}
                className="text-error-deep rounded-lg px-4 py-3.5 text-[15px] leading-5 font-semibold transition-colors hover:underline md:-ml-4 short:py-2.5"
              >
                Delete task
              </button>
            ) : (
              <Link
                href={tasksPage}
                prefetch={false}
                onClick={close}
                className="border-line text-heading hover:border-heading rounded-lg border px-7 py-3.5 text-center text-[15px] leading-5 font-semibold transition-colors md:ml-auto short:py-2.5"
              >
                Cancel
              </Link>
            )}
            <div className={saved ? "md:ml-auto" : ""}>
              <SubmitButton
                pending={pending}
                nothingToSave={saved !== undefined && !hasChanges}
              >
                {saved
                  ? pending
                    ? "Saving…"
                    : "Save changes"
                  : pending
                    ? "Adding…"
                    : "Add task"}
              </SubmitButton>
            </div>
          </div>
        </form>
      </dialog>
      {/* These hold forms of their own, so they can't be inside the one above. */}
      {saved && (
        <DeleteQuestion
          ref={deleteQuestion}
          weddingId={weddingId}
          taskId={saved.id}
          onDeleted={() => isStillOpen() && onDone("Task deleted")}
        />
      )}
      <UnsavedGuard when={hasChanges} />
    </>
  );
}

function EventField({
  label,
  events,
  ...field
}: FieldProps & { label: string; events: EventChoice[] }) {
  const { name, edited, error } = field;
  const [eventId, setEventId] = useState(field.initial);
  return (
    <div>
      <FieldLabel name={name} edited={edited} optional>
        {label}
      </FieldLabel>
      <div className="relative">
        <select
          {...describedBy(field)}
          value={events.some(({ id }) => id === eventId) ? eventId : ""}
          onChange={(event) => setEventId(event.target.value)}
          className={`${inputClass(Boolean(error), edited)} min-h-12.5 appearance-none truncate pr-10 short:min-h-10.5`}
        >
          <option value="">None</option>
          {events.map((event) => (
            <option key={event.id} value={event.id}>
              {event.name}
            </option>
          ))}
        </select>
        <Icon
          name="down"
          className="text-muted pointer-events-none absolute inset-y-0 right-3.5 my-auto size-4"
        />
      </div>
      {error && <FieldError id={`${name}-note`}>{error}</FieldError>}
      {!error && events.length === 0 && (
        <p className="text-muted mt-2 text-sm leading-[22px]">
          Events you add will be listed here.
        </p>
      )}
    </div>
  );
}

function StatusField({ initial, edited }: { initial: TaskStatus; edited: boolean }) {
  return (
    <fieldset>
      <legend className="text-body mb-2 flex w-full items-baseline justify-between text-[15px] font-semibold short:mb-1">
        {LABELS.status}
        {edited && (
          <span className="text-bronze flex items-center gap-1.5 text-[13px] font-medium">
            <span aria-hidden className="bg-gold size-1.5 rounded-full" />
            Edited
          </span>
        )}
      </legend>
      <div className="bg-section border-line grid grid-cols-3 gap-1 rounded-lg border p-1">
        {TASK_STATUSES.map((status) => (
          <label
            key={status}
            className="text-muted hover:bg-chip has-checked:bg-main has-checked:text-card has-focus-visible:outline-main flex min-h-11 cursor-pointer items-center justify-center rounded-md px-1 text-center text-[15px] font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 short:min-h-9"
          >
            <input
              type="radio"
              name="status"
              value={status}
              defaultChecked={status === initial}
              className="sr-only"
            />
            {STATUS_NAMES[status]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function DeleteQuestion({
  ref,
  weddingId,
  taskId,
  onDeleted,
}: {
  ref: Ref<HTMLDialogElement>;
  weddingId: string;
  taskId: string;
  onDeleted: () => void;
}) {
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);

  function remove() {
    if (!mayStart()) return;
    setError(null);
    startTransition(async () => {
      const result = await send(() => deleteTaskAction(weddingId, taskId));
      startTransition(() => (result.ok ? onDeleted() : setError(result.error)));
    });
  }

  return (
    <QuestionDialog
      ref={ref}
      title="Delete this task?"
      stay="Keep task"
      goOn={pending ? "Deleting…" : "Delete task"}
      onGoOn={remove}
      onClose={() => setError(null)}
      pending={pending}
      error={error}
    >
      This can&apos;t be undone.
    </QuestionDialog>
  );
}
