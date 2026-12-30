"use client";

import Link from "next/link";
import {
  type MouseEvent,
  type ReactNode,
  type Ref,
  type SubmitEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  SaveErrorBanner,
  SubmitButton,
  useFocusFirstError,
} from "@/app/(auth)/form-parts";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError, Result } from "@/lib/result";
import type { FieldProps } from "../fields";
import { type Merge, mergeEdits } from "../merge";
import { MergeBanner } from "../merge-banner";
import type { Mistakes } from "../new/step-fields";
import { QuestionDialog } from "../question-dialog";
import { send } from "../send";
import { UnsavedGuard, useUnfinished } from "../unsaved-guard";
import { Icon } from "./icons";
import { useStillOpen } from "./use-still-open";

/** What a form holds: text for every field, empty when nothing is entered. */
type Answers = Record<string, string>;

type Props<A extends Answers> = {
  subject: "expense" | "vendor";
  labels: Record<keyof A, string>;
  /** What the form starts from. */
  first: A;
  read: (form: HTMLFormElement) => A;
  /** What to fix before sending. The server checks the rest. */
  check: (form: HTMLFormElement, answers: A) => Mistakes | null;
  /**
   * Adds the record. Without it, the panel edits a saved one. If the same record is there
   * already, it can say so with `alreadyThere`, and is called with `again` on a yes.
   */
  add?: (answers: A, again: boolean) => Promise<Result<unknown>>;
  saved?: {
    save: (answers: A, opened: A) => Promise<Result<void>>;
    /** What is saved now, after someone else's change. */
    readLatest: () => Promise<Result<A>>;
    remove: () => Promise<Result<void>>;
    /** Says which record would be deleted. */
    summary: string;
  };
  /** Says a value in the message about someone else's change. */
  spell?: (name: keyof A, value: string) => string;
  page: string;
  onClose: () => void;
  /** After a change is saved, if the panel is still open. The message is for screen readers. */
  onDone: (message: string) => void;
  /** Draws the fields. Call `pick` for a choice that isn't typed into a field. */
  children: (
    field: (name: keyof A & string) => FieldProps & { label: string },
    pick: (name: keyof A & string, value: string) => void,
  ) => ReactNode;
};

/** Adds or edits one record at the side of its list. On phones it fills the screen. */
export function RecordPanel<A extends Answers>({
  subject,
  labels,
  first,
  read,
  check,
  add,
  saved,
  spell = (_, value) => value,
  page,
  onClose,
  onDone,
  children,
}: Props<A>) {
  // What the form started from. The server only saves over these answers.
  const [opened, setOpened] = useState(first);
  const [typed, setTyped] = useState(first);
  const [merge, setMerge] = useState<Merge<A> | null>(null);
  const [mergeCount, setMergeCount] = useState(0);
  const [mistakes, setMistakes] = useState<Mistakes | null>(null);
  const [banner, setBanner] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const isStillOpen = useStillOpen();
  const form = useFocusFirstError(mistakes);
  const panel = useRef<HTMLDialogElement>(null);
  const deleteQuestion = useRef<HTMLDialogElement>(null);
  const againQuestion = useRef<HTMLDialogElement>(null);
  const [alreadyThere, setAlreadyThere] = useState("");
  const closeLink = useRef<HTMLAnchorElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const pressed = useRef<EventTarget>(null);
  const { isUnfinished, setIsUnfinished, handlers } = useUnfinished();

  const names = Object.keys(labels) as (keyof A & string)[];
  const changed = names.filter((name) => typed[name] !== opened[name]);
  const hasChanges = changed.length > 0 || isUnfinished;
  const isNew = saved === undefined;
  const start = merge?.details ?? first;
  const Subject = subject === "expense" ? "Expense" : "Vendor";

  useEffect(() => {
    if (!panel.current?.open) panel.current?.showModal();
    // Opening it puts the keyboard on Close, which suits editing but not a new record.
    if (isNew) panel.current?.querySelector<HTMLInputElement>("form input")?.focus();
  }, [isNew]);

  useEffect(() => {
    if (banner || merge) message.current?.scrollIntoView({ block: "nearest" });
  }, [banner, merge]);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const answers = read(event.currentTarget);
    const wrong = check(event.currentTarget, answers);
    setBanner(null);
    setMistakes(wrong);
    if (!wrong) submitAnswers(answers);
  }

  function submitAnswers(answers: A, again = false) {
    if (!mayStart()) return;
    startTransition(async () => {
      const result = await send<unknown>(() =>
        saved ? saved.save(answers, opened) : add!(answers, again),
      );
      if (!isStillOpen()) return;
      if (result.ok && hasAlreadyThere(result.data)) {
        const { alreadyThere } = result.data;
        return startTransition(() => {
          setAlreadyThere(alreadyThere);
          againQuestion.current?.showModal();
        });
      }
      if (result.ok) {
        return startTransition(() =>
          onDone(saved ? "Changes saved" : `${Subject} added`),
        );
      }
      if (saved && result.error.code === "CONFLICT") return showLatest(answers);
      startTransition(() => showError(result.error));
    });
  }

  function showError(error: ActionError) {
    if (error.fields) setMistakes(error.fields);
    else setBanner(error);
  }

  /** Someone else saved first. Shows what they changed and keeps what was typed here. */
  async function showLatest(answers: A) {
    const latest = await send(() => saved!.readLatest());
    startTransition(() => {
      if (!latest.ok) return showError(latest.error);
      const merged = mergeEdits(names, opened, answers, latest.data);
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

  const field = (name: keyof A & string) => ({
    name,
    label: labels[name],
    initial: start[name] ?? "",
    edited: !isNew && changed.includes(name),
    error: mistakes?.[name],
  });
  const pick = (name: keyof A & string, value: string) =>
    setTyped((now) => ({ ...now, [name]: value }));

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
          onChange={({ currentTarget }) => setTyped(read(currentTarget))}
          {...handlers}
          noValidate
          className="flex h-full flex-col"
        >
          <div className="md:border-line/60 flex items-center justify-between gap-4 py-3 pr-2 pl-4 md:border-b md:py-5 md:pr-6 md:pl-8 short:py-3">
            <h2
              id="panel-title"
              className="text-heading font-serif text-[28px] leading-9 md:text-[32px] md:leading-10"
            >
              {saved ? "Edit" : "Add"} {subject}
            </h2>
            <Link
              ref={closeLink}
              href={page}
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
              {children(field, pick)}
            </div>
            <div ref={message} className="mt-6 scroll-mb-6">
              {banner && <SaveErrorBanner error={banner} />}
              {!banner && merge && (
                <MergeBanner
                  key={mergeCount}
                  merge={merge}
                  subject={subject}
                  labels={labels}
                  spellOut={(name, answers) =>
                    answers[name]
                      ? `entered “${spell(name, answers[name])}”`
                      : "cleared it"
                  }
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
                Delete
              </button>
            ) : (
              <Link
                href={page}
                prefetch={false}
                onClick={close}
                className="border-line text-heading hover:border-heading rounded-lg border px-7 py-3.5 text-center text-[15px] leading-5 font-semibold transition-colors md:ml-auto short:py-2.5"
              >
                Cancel
              </Link>
            )}
            <div className={saved ? "md:ml-auto" : ""}>
              <SubmitButton pending={pending} nothingToSave={!isNew && !hasChanges}>
                {saved
                  ? pending
                    ? "Saving…"
                    : "Save changes"
                  : pending
                    ? "Adding…"
                    : `Add ${subject}`}
              </SubmitButton>
            </div>
          </div>
        </form>
      </dialog>
      {/* These hold forms of their own, so they can't be inside the one above. */}
      {!saved && (
        <QuestionDialog
          ref={againQuestion}
          title="Add it again?"
          stay="Don’t add it"
          goOn="Add it again"
          onGoOn={() => {
            againQuestion.current?.close();
            submitAnswers(typed, true);
          }}
          isHarmless
        >
          <span className="wrap-anywhere">{alreadyThere}</span>
        </QuestionDialog>
      )}
      {saved && (
        <DeleteQuestion
          ref={deleteQuestion}
          title={`Delete this ${subject}?`}
          summary={saved.summary}
          remove={saved.remove}
          onDeleted={() => isStillOpen() && onDone(`${Subject} deleted`)}
        />
      )}
      <UnsavedGuard when={hasChanges} />
    </>
  );
}

const hasAlreadyThere = (data: unknown): data is { alreadyThere: string } =>
  typeof data === "object" && data !== null && "alreadyThere" in data;

function DeleteQuestion({
  ref,
  title,
  summary,
  remove,
  onDeleted,
}: {
  ref: Ref<HTMLDialogElement>;
  title: string;
  summary: string;
  remove: () => Promise<Result<void>>;
  onDeleted: () => void;
}) {
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);

  function goOn() {
    if (!mayStart()) return;
    setError(null);
    startTransition(async () => {
      const result = await send(remove);
      startTransition(() => (result.ok ? onDeleted() : setError(result.error)));
    });
  }

  return (
    <QuestionDialog
      ref={ref}
      title={title}
      stay="Keep it"
      goOn={pending ? "Deleting…" : "Delete"}
      onGoOn={goOn}
      onClose={() => setError(null)}
      pending={pending}
      error={error}
    >
      <span className="wrap-anywhere">{summary}</span> This can&apos;t be undone.
    </QuestionDialog>
  );
}
