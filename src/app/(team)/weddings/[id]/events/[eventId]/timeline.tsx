"use client";

import {
  type FormEvent,
  type SubmitEvent,
  useEffect,
  useId,
  useState,
  useTransition,
} from "react";
import {
  FieldError,
  inputClass,
  SaveErrorBanner,
  useFocusFirstError,
} from "@/app/(auth)/form-parts";
import { cardClass } from "@/app/_home/ui";
import { useOneAtATime } from "@/app/one-at-a-time";
import { formatClockTime } from "@/lib/dates";
import type { ActionError, Result } from "@/lib/result";
import { isNextDayStep } from "@/modules/events/times";
import type { Step, WeddingEvent } from "@/modules/events/types";
import { findMistakes, readField } from "../../../answers";
import { newId } from "../../../new-id";
import type { Mistakes } from "../../../new/step-fields";
import { send } from "../../../send";
import { UnsavedGuard, useUnfinished } from "../../../unsaved-guard";
import { Icon } from "../../icons";
import { addStepAction, removeStepAction, updateStepAction } from "../actions";

type Shared = {
  weddingId: string;
  eventId: string;
  /** Adds 1 when a form gets unsaved changes, and -1 when it has none any more. */
  countUnsaved: (change: 1 | -1) => void;
};

/** The event's day, step by step. Each step is saved on its own. */
export function Timeline({
  weddingId,
  event,
}: {
  weddingId: string;
  event: WeddingEvent;
}) {
  const [adding, setAdding] = useState(false);
  const [unsaved, setUnsaved] = useState(0);
  const { schedule: steps, startTime, endTime } = event;
  const [countUnsaved] = useState(
    () => (change: 1 | -1) => setUnsaved((count) => count + change),
  );
  const shared: Shared = { weddingId, eventId: event.id, countUnsaved };
  const isEmpty = steps.length === 0;
  return (
    <section className={`${cardClass} p-5 md:p-8`}>
      <UnsavedGuard when={unsaved > 0} />
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-heading font-serif text-2xl leading-8">Timeline</h2>
        {!isEmpty && (
          <span className="bg-section border-line/60 text-muted rounded-full border px-3 py-1 text-sm">
            {steps.length} {steps.length === 1 ? "step" : "steps"}
          </span>
        )}
      </div>

      {isEmpty ? (
        <div className="flex flex-col items-center pt-6 pb-2 text-center">
          <span className="border-line bg-section text-bronze flex h-20 w-16 items-center justify-center rounded-t-full border">
            <Icon name="clock" className="size-6" />
          </span>
          <h3 className="text-heading mt-5 font-serif text-2xl leading-8 text-balance">
            Plan the day, step by step
          </h3>
          <p className="text-muted mt-2 max-w-sm text-balance">
            Add moments such as when guests arrive, the ceremony and dinner.
          </p>
          {!adding && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="bg-main text-card hover:bg-heading mt-6 rounded-lg px-6 py-3.5 text-[15px] leading-5 font-semibold transition active:scale-[0.99]"
            >
              + Add to timeline
            </button>
          )}
        </div>
      ) : (
        <ol className="mt-4">
          {steps.map((step) => (
            <StepRow
              key={step.id}
              step={step}
              isNextDay={isNextDayStep(step.time, startTime, endTime)}
              {...shared}
            />
          ))}
        </ol>
      )}

      {(adding || !isEmpty) && (
        // Once used, the form stays, even when the last step above it is removed.
        <div
          onFocus={() => setAdding(true)}
          className="border-line/60 mt-5 border-t pt-5"
        >
          <h3 className="text-heading mb-3 text-[15px] font-semibold">Add to timeline</h3>
          <AddStep focusFirst={adding} {...shared} />
        </div>
      )}
    </section>
  );
}

function AddStep({
  focusFirst,
  weddingId,
  eventId,
  countUnsaved,
}: Shared & { focusFirst: boolean }) {
  // Each new step gets its own ID, so sending it twice adds it once.
  const [id, setId] = useState(newId);
  const [added, setAdded] = useState(0);
  return (
    <StepForm
      key={added}
      focusFirst={focusFirst || added > 0}
      submitLabel="Add"
      countUnsaved={countUnsaved}
      save={(typed) => addStepAction(weddingId, eventId, { ...typed, id })}
      onSaved={() => {
        setId(newId());
        setAdded((count) => count + 1);
      }}
      onConflict={() => setId(newId())}
    />
  );
}

function StepRow({
  step,
  isNextDay,
  weddingId,
  eventId,
  countUnsaved,
}: Shared & { step: Step; isNextDay: boolean }) {
  const [isEditing, setIsEditing] = useState(false);
  // The step as it was when the form opened. After a conflict this is empty, and the
  // latest one counts, because the person can now see it above the form.
  const [opened, setOpened] = useState<Step | null>(null);
  const { id, time, title } = opened ?? step;
  const known = { id, opened: { time, title } };

  return (
    <li className="group relative pb-5 pl-7 last:pb-0">
      <span
        aria-hidden
        className="bg-line absolute top-4 -bottom-4 left-[5px] w-px group-last:hidden"
      />
      <span
        aria-hidden
        className="border-gold bg-card absolute top-3 left-0 size-[11px] rounded-full border-2"
      />
      <div className="flex min-h-9 items-start gap-3 sm:gap-6">
        <span className="text-heading w-19 shrink-0 py-1.5 font-semibold whitespace-nowrap">
          {formatClockTime(step.time)}
          {isNextDay && (
            <span className="text-bronze block text-[13px] leading-4 font-medium">
              Next day
            </span>
          )}
        </span>
        <span className="text-body min-w-0 flex-1 py-1.5 wrap-anywhere">
          {step.title}
        </span>
        {!isEditing && (
          <button
            type="button"
            aria-label={`Edit ${formatClockTime(step.time)}, ${step.title}`}
            onClick={() => {
              setOpened(step);
              setIsEditing(true);
            }}
            className="text-muted hover:text-heading hover:bg-section -my-1 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors"
          >
            <Icon name="edit" className="size-4.5" />
          </button>
        )}
      </div>
      {isEditing && (
        <div className="bg-section mt-2 rounded-lg p-3">
          <StepForm
            initial={{ time, title }}
            focusFirst
            submitLabel="Save"
            countUnsaved={countUnsaved}
            save={(typed) => updateStepAction(weddingId, eventId, { ...known, ...typed })}
            remove={() => removeStepAction(weddingId, eventId, known)}
            onSaved={() => setIsEditing(false)}
            onConflict={() => setOpened(null)}
            onCancel={() => setIsEditing(false)}
          />
        </div>
      )}
    </li>
  );
}

type Typed = Pick<Step, "time" | "title">;

/** A time and a title. What was typed stays when saving fails. */
function StepForm({
  initial,
  focusFirst,
  submitLabel,
  countUnsaved,
  save,
  remove,
  onSaved,
  onConflict,
  onCancel,
}: {
  initial?: Typed;
  focusFirst: boolean;
  submitLabel: string;
  countUnsaved: Shared["countUnsaved"];
  save: (typed: Typed) => Promise<Result<void>>;
  remove?: () => Promise<Result<void>>;
  onSaved: () => void;
  onConflict?: () => void;
  onCancel?: () => void;
}) {
  const [mistakes, setMistakes] = useState<Mistakes | null>(null);
  const [banner, setBanner] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const form = useFocusFirstError(mistakes);
  const formId = useId();
  const [isChanged, setIsChanged] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const { isUnfinished, handlers } = useUnfinished();
  const hasChanges = isChanged || isUnfinished;

  useEffect(() => {
    if (!hasChanges) return;
    countUnsaved(1);
    return () => countUnsaved(-1);
  }, [hasChanges, countUnsaved]);

  const readTyped = (typedIn: HTMLFormElement): Typed => ({
    time: readField(typedIn, "time"),
    title: readField(typedIn, "title"),
  });

  function noteChange({ currentTarget }: FormEvent<HTMLFormElement>) {
    const { time, title } = readTyped(currentTarget);
    setIsChanged(time !== (initial?.time ?? "") || title !== (initial?.title ?? ""));
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = readTyped(event.currentTarget);
    const wrong = findMistakes(event.currentTarget, typed, ["time", "title"]);
    if (wrong) {
      setBanner(null);
      return setMistakes(wrong);
    }
    run(() => save(typed));
  }

  function run(request: () => Promise<Result<void>>) {
    if (!mayStart()) return;
    setBanner(null);
    setMistakes(null);
    startTransition(async () => {
      const result = await send(request);
      startTransition(() => {
        if (result.ok) return onSaved();
        if (result.error.code === "CONFLICT") onConflict?.();
        if (result.error.fields) setMistakes(result.error.fields);
        else setBanner(result.error);
      });
    });
  }

  const field = (name: keyof Typed, label: string) => ({
    name,
    defaultValue: initial?.[name],
    "aria-label": label,
    "aria-invalid": mistakes?.[name] ? true : undefined,
    "aria-describedby": mistakes?.[name] ? `${formId}-${name}` : undefined,
  });

  return (
    <form ref={form} onSubmit={submit} onChange={noteChange} {...handlers} noValidate>
      {banner && <SaveErrorBanner error={banner} />}
      <div className="grid grid-cols-[1fr_auto] items-start gap-3 sm:grid-cols-[9.5rem_1fr_auto]">
        <div className="max-sm:col-span-2">
          <input
            {...field("time", "Time")}
            type="time"
            autoFocus={focusFirst}
            className={`${inputClass(Boolean(mistakes?.time))} min-h-12.5 appearance-none pr-3 short:min-h-10.5`}
          />
          {mistakes?.time && (
            <FieldError id={`${formId}-time`}>{mistakes.time}</FieldError>
          )}
        </div>
        <div className="min-w-0">
          <input
            {...field("title", "What happens")}
            type="text"
            placeholder="What happens"
            autoComplete="off"
            className={`${inputClass(Boolean(mistakes?.title))} min-h-12.5 pr-4 short:min-h-10.5`}
          />
          {mistakes?.title && (
            <FieldError id={`${formId}-title`}>{mistakes.title}</FieldError>
          )}
        </div>
        <button
          type="submit"
          disabled={pending}
          className="bg-main text-card hover:bg-heading min-h-12.5 rounded-lg px-6 text-[15px] font-semibold transition active:scale-[0.99] disabled:opacity-70 short:min-h-10.5"
        >
          {submitLabel}
        </button>
      </div>
      {remove && isAsking && (
        <div
          role="group"
          aria-label="Remove this step?"
          className="border-line/60 mt-3 flex flex-wrap items-center justify-between gap-x-3 border-t pt-2"
        >
          <p className="text-body px-3 py-1 text-[15px]">Remove this step?</p>
          <div className="flex gap-1">
            <QuietButton disabled={pending} onClick={() => setIsAsking(false)} takesFocus>
              Keep it
            </QuietButton>
            <QuietButton disabled={pending} onClick={() => run(remove)} isDanger>
              Yes, remove
            </QuietButton>
          </div>
        </div>
      )}
      {remove && !isAsking && (
        <div className="mt-2 flex justify-between gap-3">
          <QuietButton disabled={pending} onClick={() => setIsAsking(true)} isDanger>
            Remove
          </QuietButton>
          <QuietButton disabled={pending} onClick={onCancel}>
            Cancel
          </QuietButton>
        </div>
      )}
    </form>
  );
}

function QuietButton({
  isDanger = false,
  takesFocus = false,
  disabled,
  onClick,
  children,
}: {
  isDanger?: boolean;
  /** Moves the keyboard here when the button appears. */
  takesFocus?: boolean;
  disabled: boolean;
  onClick?: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      autoFocus={takesFocus}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-lg px-3 py-2.5 text-[15px] leading-5 font-semibold transition-colors hover:underline disabled:opacity-70 ${isDanger ? "text-error-deep" : "text-muted hover:text-heading"}`}
    >
      {children}
    </button>
  );
}
