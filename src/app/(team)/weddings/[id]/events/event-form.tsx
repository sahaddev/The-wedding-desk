"use client";

import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type SubmitEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  Field,
  FieldError,
  SaveErrorBanner,
  SubmitButton,
  useFocusFirstError,
} from "@/app/(auth)/form-parts";
import { ButtonLink } from "@/app/_home/ui";
import { useOneAtATime } from "@/app/one-at-a-time";
import { formatClockTime } from "@/lib/dates";
import type { ActionError, Result } from "@/lib/result";
import { namePlace, type TimeZone } from "@/lib/time-zones";
import { endsNextDay } from "@/modules/events/times";
import {
  EVENT_NAMES,
  EVENT_TYPES,
  type EventDetails,
  type EventType,
  type SharedEventDetails,
  sharedDetails,
  type WeddingEvent,
} from "@/modules/events/types";
import { getLatestWeddingAction } from "../../actions";
import { findMistakes, findUnfinished, readField } from "../../answers";
import { DateField, TextAreaField, TimeField } from "../../fields";
import { type Merge, mergeEdits } from "../../merge";
import { MergeBanner } from "../../merge-banner";
import { newId } from "../../new-id";
import type { Mistakes } from "../../new/step-fields";
import { send } from "../../send";
import { UnsavedGuard, useUnfinished } from "../../unsaved-guard";
import { withChecks } from "../checks";
import { useStillOpen } from "../use-still-open";
import { createEventAction, getLatestEventAction, updateEventAction } from "./actions";
import { DETAIL_NAMES, LABELS, readEventDetails, spellOut, suggest } from "./details";

type Props = {
  weddingId: string;
  today: string;
  timeZone: TimeZone;
} & (
  | { saved: WeddingEvent }
  | {
      saved?: undefined;
      firstType: EventType;
      /** The wedding's own details, which a Wedding event starts from and shares. */
      wedding: SharedEventDetails;
      hasWeddingEvent: boolean;
    }
);

/** Adds an event, or edits the `saved` one. */
export function EventForm(props: Props) {
  const { weddingId, today, timeZone, saved } = props;
  const [type, setType] = useState(saved ? saved.type : props.firstType);
  // What the form started from. The server only saves over these details.
  const [opened, setOpened] = useState<EventDetails>(() =>
    saved ? saved : suggest(props.firstType, props.wedding),
  );
  const [wedding, setWedding] = useState(saved ? null : props.wedding);
  const [typed, setTyped] = useState(opened);
  // What the fields hold at first. A field starts again from it when its key changes.
  const [start, setStart] = useState(opened);
  const [fillCount, setFillCount] = useState(0);
  const [keys, setKeys] = useState<Partial<Record<keyof EventDetails, number>>>({});
  // The answers that are the person's own, also when they match a suggestion.
  const own = useRef(new Set<keyof EventDetails>());
  const [merge, setMerge] = useState<Merge<EventDetails> | null>(null);
  const [mistakes, setMistakes] = useState<Mistakes | null>(null);
  const [banner, setBanner] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const isStillOpen = useStillOpen("pathname");
  const form = useFocusFirstError(mistakes);
  const message = useRef<HTMLDivElement>(null);
  const eventId = useRef<string>(null);
  const { isUnfinished, handlers } = useUnfinished();
  const router = useRouter();

  const eventsPage = `/weddings/${weddingId}/events`;
  const donePage = saved ? `${eventsPage}/${saved.id}` : eventsPage;
  const changed = DETAIL_NAMES.filter((name) => typed[name] !== opened[name]);
  const edited = new Set(saved ? changed : []);
  const hasChanges = changed.length > 0 || isUnfinished;
  // A Wedding event can stay undecided when the wedding itself is. It has no time then.
  const mayBeUndecided = saved !== undefined && opened.day === null;
  const isUndecided = mayBeUndecided && typed.day === null;

  // The save button can be far from the message, or cover it on a phone.
  useEffect(() => {
    if (banner || merge) message.current?.scrollIntoView({ block: "nearest" });
  }, [banner, merge]);

  /** Puts these details in the fields. A half-typed date or time stays as it is. */
  function fill(details: EventDetails) {
    if (!form.current) return;
    const shown = readEventDetails(form.current);
    const unfinished = findUnfinished(form.current) ?? {};
    const isKept = (name: keyof EventDetails) =>
      name in unfinished || shown[name] === details[name];
    const next = Object.fromEntries(
      DETAIL_NAMES.map((name) => [name, isKept(name) ? shown[name] : details[name]]),
    ) as EventDetails;
    const count = fillCount + 1;
    const refilled = DETAIL_NAMES.filter((name) => !isKept(name));
    setTyped(next);
    setStart(next);
    setFillCount(count);
    setKeys({ ...keys, ...Object.fromEntries(refilled.map((name) => [name, count])) });
  }

  function showTyped({ currentTarget, target }: FormEvent<HTMLFormElement>) {
    const details = readEventDetails(currentTarget);
    const nextType = readField(currentTarget, "type") as EventType;
    if (saved || !wedding || nextType === type) {
      const name = (target as HTMLInputElement).name as keyof EventDetails;
      if (details[name] === opened[name]) own.current.delete(name);
      else own.current.add(name);
      return setTyped(details);
    }

    // Another kind of event brings its own suggestions, but keeps what was typed.
    const suggestions = suggest(nextType, wedding);
    setType(nextType);
    setOpened(suggestions);
    setMerge(null);
    setMistakes(null);
    fill({
      ...suggestions,
      ...Object.fromEntries([...own.current].map((name) => [name, details[name]])),
    });
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const details = readEventDetails(event.currentTarget);
    const wrong = findMistakes(
      event.currentTarget,
      { name: details.name, day: details.day ?? "" },
      mayBeUndecided ? ["name"] : ["name", "day"],
    );
    setBanner(null);
    setMistakes(wrong);
    if (wrong || !mayStart()) return;
    startTransition(async () => {
      const result = await send(() => save(details));
      if (result.ok) {
        if (!isStillOpen()) return; // they have gone somewhere else meanwhile
        const moved =
          type === "wedding" && details.day !== null && details.day !== opened.day;
        return router.replace(withChecks(donePage, { date: moved, end: false }));
      }
      const isShared = saved || type === "wedding";
      if (isShared && result.error.code === "CONFLICT") {
        return showLatest(details, result.error);
      }
      startTransition(() => showError(result.error));
    });
  }

  function save(details: EventDetails): Promise<Result<unknown>> {
    if (saved) return updateEventAction(weddingId, saved.id, { ...details, opened });
    eventId.current ??= newId();
    return createEventAction(weddingId, {
      ...details,
      eventId: eventId.current,
      type,
      ...(type === "wedding" && { opened }),
    });
  }

  function showError(error: ActionError) {
    if (error.fields) setMistakes(error.fields);
    else setBanner(error);
  }

  /** Someone else saved first. Shows what they changed and keeps what was typed here. */
  async function showLatest(details: EventDetails, conflict: ActionError) {
    const latest = await send(() => readLatest());
    startTransition(() => {
      if (!latest.ok) return showError(latest.error);
      const merged = mergeEdits(DETAIL_NAMES, opened, details, latest.data);
      if (merged.changes.length === 0) return showError(conflict);
      if (!saved) setWedding(latest.data);
      setMerge(merged);
      setOpened(latest.data);
      own.current = new Set(
        DETAIL_NAMES.filter((name) => merged.details[name] !== latest.data[name]),
      );
      fill(merged.details);
    });
  }

  async function readLatest(): Promise<Result<EventDetails>> {
    if (saved) return getLatestEventAction(weddingId, saved.id);
    const latest = await getLatestWeddingAction(weddingId);
    if (!latest.ok) return latest;
    return { ok: true, data: { ...opened, ...sharedDetails(latest.data) } };
  }

  const shared = (name: keyof EventDetails) => ({
    name,
    label: LABELS[name],
    initial: start[name] ?? "",
    edited: edited.has(name),
    error: mistakes?.[name],
  });

  return (
    <>
      <UnsavedGuard when={hasChanges} />
      <form ref={form} onSubmit={submit} onChange={showTyped} {...handlers} noValidate>
        {!saved && (
          <TypeChips
            type={type}
            weddingTaken={props.hasWeddingEvent}
            error={mistakes?.type}
          />
        )}
        <div className="space-y-5">
          <Field
            key={`name-${keys.name}`}
            {...shared("name")}
            type="text"
            placeholder="Such as Cocktail night"
            autoComplete="off"
            required
          />
          <DateField key={`day-${keys.day}`} {...shared("day")} today={today} />
          <div>
            <div className="grid grid-cols-2 items-start gap-3 md:gap-4">
              <TimeField
                key={`startTime-${keys.startTime}`}
                {...shared("startTime")}
                disabled={isUndecided}
              />
              <TimeField
                key={`endTime-${keys.endTime}`}
                {...shared("endTime")}
                disabled={isUndecided}
              />
            </div>
            <p className="text-muted mt-2 text-sm leading-[22px]">
              {isUndecided
                ? "Choose the date first, then the time."
                : `Times are in ${namePlace(timeZone, typed.day ?? today)}.`}
              {!isUndecided && endsNextDay(typed.startTime, typed.endTime) && (
                <> It ends at {formatClockTime(typed.endTime!)} the next day.</>
              )}
            </p>
          </div>
          <Field
            key={`venue-${keys.venue}`}
            {...shared("venue")}
            type="text"
            placeholder="Such as Lakeview Lawn"
            autoComplete="off"
            optional
          />
          <Field
            key={`mapUrl-${keys.mapUrl}`}
            {...shared("mapUrl")}
            type="url"
            placeholder="https://maps.app.goo.gl/…"
            autoComplete="off"
            optional
          />
          <TextAreaField
            key={`notes-${keys.notes}`}
            {...shared("notes")}
            label="Notes for the team"
            rows={3}
            placeholder="Such as set-up times or who to call"
          />
        </div>
        {type === "wedding" && (
          <p className="bg-section text-muted mt-5 rounded-lg px-4 py-3 text-sm leading-[22px]">
            The date, start time, venue and map link are the same as in your wedding
            details. Changing them here changes them there too.
          </p>
        )}

        <div ref={message} className="mt-6 scroll-mt-20 scroll-mb-28">
          {banner && <SaveErrorBanner error={banner} />}
          {!banner && merge && (
            <MergeBanner
              key={fillCount}
              merge={merge}
              subject={saved ? "event" : "wedding"}
              labels={LABELS}
              spellOut={spellOut}
            />
          )}
        </div>
        <div className="max-md:contents md:flex md:items-center md:justify-end md:gap-3">
          <div className="grid">
            <ButtonLink href={donePage} look="outline">
              Cancel
            </ButtonLink>
          </div>
          <div className="bg-page md:bg-card max-md:sticky max-md:bottom-0 max-md:-mx-4 max-md:mt-1 max-md:px-4 max-md:py-3">
            <SubmitButton pending={pending} nothingToSave={Boolean(saved) && !hasChanges}>
              {saved
                ? pending
                  ? "Saving…"
                  : "Save changes"
                : pending
                  ? "Adding…"
                  : "Add event"}
            </SubmitButton>
          </div>
        </div>
      </form>
    </>
  );
}

function TypeChips({
  type,
  weddingTaken,
  error,
}: {
  type: EventType;
  weddingTaken: boolean;
  error?: string;
}) {
  return (
    <div className="mb-6">
      <div
        role="radiogroup"
        aria-label="Kind of event"
        aria-invalid={error ? true : undefined}
        aria-describedby={error || weddingTaken ? "type-note" : undefined}
        tabIndex={-1}
        className="flex flex-wrap gap-2 outline-none"
      >
        {EVENT_TYPES.map((value) => (
          <label
            key={value}
            className="bg-section border-line text-muted hover:border-main/50 has-checked:bg-main has-checked:border-main has-checked:text-card has-focus-visible:outline-main has-disabled:bg-chip has-disabled:text-placeholder has-disabled:border-chip flex min-h-11 cursor-pointer items-center rounded-full border px-3.5 text-[15px] font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-disabled:cursor-not-allowed"
          >
            <input
              type="radio"
              name="type"
              value={value}
              defaultChecked={value === type}
              disabled={value === "wedding" && weddingTaken}
              className="sr-only"
            />
            {EVENT_NAMES[value] || "Your own"}
          </label>
        ))}
      </div>
      {error ? (
        <FieldError id="type-note">{error}</FieldError>
      ) : (
        weddingTaken && (
          <p id="type-note" className="text-muted mt-2 text-sm leading-[22px]">
            Your Wedding event is already added.
          </p>
        )
      )}
    </div>
  );
}
