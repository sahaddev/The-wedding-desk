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
import { flushSync } from "react-dom";
import {
  SaveErrorBanner,
  SubmitButton,
  useFocusFirstError,
} from "@/app/(auth)/form-parts";
import { ButtonLink } from "@/app/_home/ui";
import { useOneAtATime } from "@/app/one-at-a-time";
import { formatClockTime, todayIn } from "@/lib/dates";
import type { ActionError } from "@/lib/result";
import { endAfterMove } from "@/modules/events/times";
import type { Wedding, WeddingDetails } from "@/modules/weddings/weddings";
import { getLatestWeddingAction, updateWeddingAction } from "../../actions";
import { findMistakes } from "../../answers";
import type { Merge } from "../../merge";
import { MergeBanner } from "../../merge-banner";
import type { Mistakes } from "../../new/step-fields";
import { send } from "../../send";
import { UnsavedGuard, useUnfinished } from "../../unsaved-guard";
import { withChecks } from "../checks";
import { useStillOpen } from "../use-still-open";
import { DETAIL_NAMES, LABELS, readAllDetails, REQUIRED, spellOut } from "./details";
import { EditFields } from "./edit-fields";
import { InvitationCard } from "./invitation-card";
import { mergeDetails } from "./merge";

/** The form, and an invitation card that shows what is typed straight away. */
export function EditForm({
  saved,
  today: todayAtOpening,
  eventEnd,
}: {
  saved: Wedding;
  /** Where the wedding is. */
  today: string;
  /** When the Wedding event ends. A new start time can make that impossible. */
  eventEnd: string | null;
}) {
  // The details this form started from. The server only saves over these.
  const [opened, setOpened] = useState<WeddingDetails>(saved);
  const [typed, setTyped] = useState<WeddingDetails>(saved);
  const [merge, setMerge] = useState<Merge<WeddingDetails> | null>(null);
  const [today, setToday] = useState(todayAtOpening);
  const [mergeCount, setMergeCount] = useState(0);
  const [mistakes, setMistakes] = useState<Mistakes | null>(null);
  const [banner, setBanner] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const isStillOpen = useStillOpen("pathname");
  const form = useFocusFirstError(mistakes);
  const message = useRef<HTMLDivElement>(null);
  const { isUnfinished, setIsUnfinished, handlers } = useUnfinished();
  const router = useRouter();
  const dashboard = `/weddings/${saved.id}`;
  const edited = new Set(DETAIL_NAMES.filter((name) => typed[name] !== opened[name]));
  const hasChanges = edited.size > 0 || isUnfinished;
  const losesEnd =
    eventEnd !== null &&
    !isUnfinished &&
    !endAfterMove(opened.startTime, typed.startTime, eventEnd);

  // The save button can be far from the message, or cover it on a phone.
  useEffect(() => {
    if (banner || merge) message.current?.scrollIntoView({ block: "nearest" });
  }, [banner, merge]);

  function showDetails(details: WeddingDetails) {
    setTyped(details);
    // Another time zone can have another date already.
    if (details.timeZone !== typed.timeZone) setToday(todayIn(details.timeZone));
  }

  function showTyped({ currentTarget }: FormEvent<HTMLFormElement>) {
    // Unticking "We haven't decided yet" must bring the date back before it is read.
    flushSync(() => {});
    showDetails(readAllDetails(currentTarget));
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const details = readAllDetails(event.currentTarget);
    const wrong = findMistakes(event.currentTarget, details, REQUIRED);
    setBanner(null);
    setMistakes(wrong);
    if (wrong || !mayStart()) return;
    startTransition(async () => {
      const result = await send(() =>
        updateWeddingAction(saved.id, { ...details, opened }),
      );
      if (result.ok) {
        if (!isStillOpen()) return; // they have gone somewhere else meanwhile
        const { weddingDate } = details;
        const moved = weddingDate !== null && weddingDate !== opened.weddingDate;
        const checks = { date: moved, end: result.data.clearedEndTime };
        return router.push(withChecks(dashboard, checks));
      }
      if (result.error.code === "CONFLICT") return showLatest(details);
      startTransition(() => showError(result.error));
    });
  }

  function showError(error: ActionError) {
    if (error.fields) setMistakes(error.fields);
    else setBanner(error);
  }

  /** Someone else saved first. Shows what they changed and keeps what was typed here. */
  async function showLatest(details: WeddingDetails) {
    const latest = await send(() => getLatestWeddingAction(saved.id));
    startTransition(() => {
      if (!latest.ok) return showError(latest.error);
      const merged = mergeDetails(opened, details, latest.data);
      setMerge(merged);
      showDetails(merged.details);
      setOpened(latest.data);
      setMergeCount((count) => count + 1);
      setIsUnfinished(false);
    });
  }

  return (
    <div className="mt-6 grid gap-8 xl:mt-8 xl:grid-cols-[11fr_9fr] xl:items-start xl:gap-10">
      <section
        aria-label="Preview"
        className="w-full xl:sticky xl:top-8 xl:order-last xl:mx-auto xl:max-w-100 xl:short:top-4"
      >
        <p aria-hidden className="text-muted mb-2 text-sm font-medium">
          Preview
        </p>
        <InvitationCard details={typed} edited={edited} today={today} />
        <p
          role="status"
          className="text-bronze mt-3 min-h-5 text-sm leading-5 font-medium xl:text-center"
        >
          {hasChanges && "Changes are not saved yet."}
        </p>
      </section>

      <UnsavedGuard when={hasChanges} />
      <form ref={form} onSubmit={submit} onChange={showTyped} {...handlers} noValidate>
        {/* A new key makes the fields start again from the merged details. */}
        <EditFields
          key={mergeCount}
          start={merge?.details ?? opened}
          typed={typed}
          edited={edited}
          mistakes={mistakes ?? {}}
          today={today}
          startNote={
            losesEnd &&
            `Your Wedding event ends at ${formatClockTime(eventEnd)}, which won’t fit any more. Saving clears that end time.`
          }
        />
        <div ref={message} className="mt-6 scroll-mt-20 scroll-mb-28">
          {banner && <SaveErrorBanner error={banner} />}
          {!banner && merge && (
            <MergeBanner
              key={mergeCount}
              merge={merge}
              subject="wedding"
              labels={LABELS}
              spellOut={(name, details) => spellOut(name, details, today)}
            />
          )}
        </div>
        <div className="max-md:contents md:flex md:items-center md:justify-end md:gap-3">
          <div className="grid">
            <ButtonLink href={dashboard} look="outline">
              Cancel
            </ButtonLink>
          </div>
          <div className="bg-page max-md:sticky max-md:bottom-0 max-md:-mx-4 max-md:mt-1 max-md:px-4 max-md:py-3">
            <SubmitButton pending={pending} nothingToSave={!hasChanges}>
              {pending ? "Saving…" : "Save changes"}
            </SubmitButton>
          </div>
        </div>
      </form>
    </div>
  );
}
