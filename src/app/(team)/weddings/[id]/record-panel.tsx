"use client";

import Link from "next/link";
import {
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
import { panelBodyClass, panelFooterClass, SidePanel } from "./side-panel";
import { useStillOpen } from "./use-still-open";

/** What a form holds: text for every field, empty when nothing is entered. */
type Answers = Record<string, string>;

type Props<A extends Answers> = {
  subject: "expense" | "vendor" | "family";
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
    /** What Delete does. Without it, there is a Cancel button instead. */
    deletion?: {
      remove: () => Promise<Result<void>>;
      /** Says which record would be deleted. */
      summary: string;
    };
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
  const deleteQuestion = useRef<HTMLDialogElement>(null);
  const againQuestion = useRef<HTMLDialogElement>(null);
  const [alreadyThere, setAlreadyThere] = useState("");
  const message = useRef<HTMLDivElement>(null);
  const { isUnfinished, setIsUnfinished, handlers } = useUnfinished();

  const names = Object.keys(labels) as (keyof A & string)[];
  const changed = names.filter((name) => typed[name] !== opened[name]);
  const hasChanges = changed.length > 0 || isUnfinished;
  const isNew = saved === undefined;
  const start = merge?.details ?? first;
  const Subject = subject.charAt(0).toUpperCase() + subject.slice(1);

  useEffect(() => {
    // Opening it puts the keyboard on Close, which suits editing but not a new record.
    if (isNew) form.current?.querySelector("input")?.focus();
  }, [isNew, form]);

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
  function close() {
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
      <SidePanel
        title={`${saved ? "Edit" : "Add"} ${subject}`}
        page={page}
        onClose={close}
      >
        <form
          ref={form}
          onSubmit={submit}
          onChange={({ currentTarget }) => setTyped(read(currentTarget))}
          {...handlers}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div inert={pending} className={panelBodyClass}>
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

          <div className={`${panelFooterClass} max-md:flex-col-reverse md:items-center`}>
            {saved?.deletion ? (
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
                onClick={(event) => {
                  event.preventDefault();
                  close();
                }}
                className="border-line text-heading hover:border-heading rounded-lg border px-7 py-3.5 text-center text-[15px] leading-5 font-semibold transition-colors md:ml-auto short:py-2.5"
              >
                Cancel
              </Link>
            )}
            <div className={saved?.deletion ? "md:ml-auto" : ""}>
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
      </SidePanel>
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
      {saved?.deletion && (
        <DeleteQuestion
          ref={deleteQuestion}
          title={`Delete this ${subject}?`}
          summary={saved.deletion.summary}
          remove={saved.deletion.remove}
          onDeleted={() => isStillOpen() && onDone(`${Subject} deleted`)}
        />
      )}
      <UnsavedGuard when={hasChanges} />
    </>
  );
}

const hasAlreadyThere = (data: unknown): data is { alreadyThere: string } =>
  typeof data === "object" && data !== null && "alreadyThere" in data;

/** Asks first, then deletes. Open it with `showModal()`. */
export function DeleteQuestion({
  ref,
  title,
  summary,
  after = "This can’t be undone.",
  remove,
  onDeleted,
}: {
  ref: Ref<HTMLDialogElement>;
  title: string;
  summary: string;
  /** What else to know. */
  after?: string;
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
      <span className="wrap-anywhere">{summary}</span> {after}
    </QuestionDialog>
  );
}
