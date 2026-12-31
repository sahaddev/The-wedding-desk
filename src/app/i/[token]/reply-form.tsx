"use client";

import {
  type SubmitEvent,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { send } from "@/app/(team)/weddings/send";
import { Icon } from "@/app/(team)/weddings/[id]/icons";
import { ErrorBanner, FieldError } from "@/app/(auth)/form-parts";
import { useOneAtATime } from "@/app/one-at-a-time";
import { useUnsaved } from "@/app/unsaved";
import {
  type FamilyEvent,
  MAX_PEOPLE,
  type ReplyStatus,
} from "@/modules/invitations/types";
import { submitRsvpAction } from "./actions";
import { isSaved, NotSaved, useDraft } from "./event-list";

const HOW_MANY = "Enter how many people are coming";
const ONE_NUMBER = "Enter one whole number, such as 4";

/** An empty field counts as 0. Anything but one whole number, like `2-3`, is `null`. */
const readCount = (typed: string) => (/^\d*$/.test(typed.trim()) ? Number(typed) : null);
const describe = ({ status, headcount }: NonNullable<FamilyEvent["reply"]>) =>
  status === "coming" ? `Coming • ${people(headcount)}` : "Not coming";
const people = (count: number) => (count === 1 ? "1 person" : `${count} people`);

/** What the family answered, or the questions that ask it. */
export function ReplyForm({ token, event }: { token: string; event: FamilyEvent }) {
  const [isChanging, setIsChanging] = useState(false);
  const [wasSent, setWasSent] = useState(false);
  const { name, reply, isClosed } = event;
  const { draft, keep } = useDraft(event.id);
  const thanks = useRef<HTMLParagraphElement>(null);

  const isUnsent = draft !== null && !isSaved(draft, reply);

  // It can be saved without an answer from the server, when the connection drops.
  useEffect(() => {
    if (draft && !isUnsent) keep(null);
  }, [draft, isUnsent, keep]);

  // The form is gone after sending, which would otherwise drop the keyboard.
  useEffect(() => {
    if (wasSent && !isChanging) thanks.current?.focus();
  }, [wasSent, isChanging]);

  if (isClosed) {
    return (
      <div className="border-line/60 border-t pt-5">
        {isUnsent && (
          <div className="mb-5">
            <NotSaved>
              Your {draft.isChange ? "change" : "reply"} wasn’t saved, because replies for
              this event are now closed. Please call the family.
            </NotSaved>
          </div>
        )}
        <p className="text-body flex flex-wrap items-center gap-x-3 gap-y-2 font-medium">
          {reply && (
            <>
              Your reply
              <span
                className={`rounded-full px-3 py-1 text-sm leading-5 ${reply.status === "coming" ? "bg-mint-light/70 text-heading" : "bg-chip text-muted"}`}
              >
                {describe(reply)}
              </span>
            </>
          )}
        </p>
        <p className="text-muted mt-2 text-[15px]">Replies are closed</p>
      </div>
    );
  }

  // Someone else with the same link can reply first. An answer chosen here must stay then.
  if (reply && !isChanging && !isUnsent) {
    const isComing = reply.status === "coming";
    return (
      <div
        className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-4 py-4 ${isComing ? "border-mint/60 bg-mint-light/30" : "border-line/60 bg-section"}`}
      >
        <p
          ref={thanks}
          tabIndex={-1}
          className="text-heading flex min-w-0 items-start gap-2.5 font-medium outline-none"
        >
          {isComing && <Icon name="check" className="mt-0.5 size-5" />}
          {isComing
            ? `Thank you! ${people(reply.headcount)} coming.`
            : "Thank you for letting us know."}
        </p>
        <button
          type="button"
          onClick={() => setIsChanging(true)}
          aria-label={`Change reply for ${name}`}
          className="text-main hover:text-heading decoration-bronze/60 py-2 text-[15px] leading-5 font-semibold underline underline-offset-4"
        >
          Change reply
        </button>
      </div>
    );
  }

  return (
    <Questions
      token={token}
      event={event}
      onSent={() => {
        keep(null);
        setWasSent(true);
        setIsChanging(false);
      }}
      onKeep={() => {
        keep(null);
        setIsChanging(false);
      }}
    />
  );
}

function Questions({
  token,
  event: { id, name, day, startTime, reply },
  onSent,
  onKeep,
}: {
  token: string;
  event: FamilyEvent;
  onSent: () => void;
  /** Only when there is an earlier reply to keep. */
  onKeep: () => void;
}) {
  const [status, setStatus] = useState<ReplyStatus | null>(reply?.status ?? null);
  const [count, setCount] = useState(String(reply?.headcount || 1));
  const [problem, setProblem] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const field = useRef<HTMLInputElement>(null);
  const fieldId = useId();

  const { draft, keep } = useDraft(id);
  const isUnsent = draft !== null;
  const typed = readCount(count);
  const [first] = useState(reply);
  const hasNewReply =
    reply !== null &&
    (reply.status !== first?.status || reply.headcount !== first.headcount);
  useUnsaved(isUnsent);

  // Someone can choose an answer and think that this was all.
  useEffect(() => {
    if (!isUnsent) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [isUnsent]);

  function choose(next: ReplyStatus, nextCount = count) {
    setStatus(next);
    setCount(nextCount);
    setProblem(null);
    const draft = {
      status: next,
      headcount: next === "coming" ? readCount(nextCount) : 0,
      isChange: reply !== null,
    };
    keep(isSaved(draft, reply) ? null : draft);
  }
  const changeCount = (next: string) => choose("coming", next);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!status) return;
    setError(null);
    if (status === "coming" && (typed === null || typed < 1 || typed > MAX_PEOPLE)) {
      setProblem(
        typed === null
          ? ONE_NUMBER
          : typed < 1
            ? HOW_MANY
            : `Enter ${MAX_PEOPLE} people or fewer`,
      );
      return field.current?.focus();
    }
    if (!mayStart()) return;
    const answer = status === "coming" ? { status, headcount: typed } : { status };
    startTransition(async () => {
      const result = await send(() =>
        submitRsvpAction(token, {
          eventId: id,
          day,
          startTime,
          answer,
          seenReply: reply,
        }),
      );
      startTransition(() => {
        if (result.ok) onSent();
        else setError(result.error.message);
      });
    });
  }

  const stepClass =
    "border-line bg-card text-main hover:border-main focus-visible:outline-main disabled:text-placeholder flex size-11 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:hover:border-line";

  return (
    <form onSubmit={submit} noValidate className="border-line/60 border-t pt-5">
      <fieldset disabled={pending}>
        <legend className="text-body float-left mb-4 w-full text-lg leading-6 font-semibold">
          Will you join us?<span className="sr-only"> ({name})</span>
        </legend>
        {hasNewReply && (
          <p
            role="status"
            className="bg-gold-light/50 text-body clear-both mb-4 rounded-lg px-4 py-3 text-[15px] leading-6"
          >
            Your family’s reply is now “{describe(reply)}”. Your answer below isn’t sent
            yet.
          </p>
        )}
        <div className="clear-both grid grid-cols-2 gap-3">
          {(["coming", "not_coming"] as const).map((value) => (
            <label
              key={value}
              className={`has-focus-visible:outline-main flex cursor-pointer items-center justify-center rounded-lg border px-4 py-3.5 text-[15px] leading-5 font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${status === value ? "bg-main border-main text-card" : "border-line text-main hover:border-main"}`}
            >
              <input
                type="radio"
                name="status"
                value={value}
                checked={status === value}
                onChange={() => choose(value)}
                className="sr-only"
              />
              {value === "coming" ? "Coming" : "Not coming"}
            </label>
          ))}
        </div>

        {status && (
          <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-start">
            {status === "coming" && (
              <div className="md:flex-1">
                <div
                  className={`bg-section flex items-center justify-between gap-3 rounded-lg border py-2 pr-2.5 pl-4 ${problem ? "border-error" : "border-line/60"}`}
                >
                  <label htmlFor={fieldId} className="text-body text-[15px] leading-5">
                    How many people?
                  </label>
                  <span className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="One fewer"
                      disabled={typed === null || typed <= 1}
                      onClick={() => changeCount(String((typed ?? 0) - 1))}
                      className={stepClass}
                    >
                      <Icon name="minus" className="size-4.5" />
                    </button>
                    <input
                      ref={field}
                      id={fieldId}
                      inputMode="numeric"
                      autoComplete="off"
                      value={count}
                      maxLength={12}
                      onChange={({ target }) => changeCount(target.value)}
                      onFocus={({ target }) => target.select()}
                      aria-invalid={problem ? true : undefined}
                      aria-describedby={problem ? `${fieldId}-note` : undefined}
                      className="text-body focus:border-main focus:bg-card h-11 w-13 rounded-lg border border-transparent bg-transparent text-center text-lg font-semibold outline-none"
                    />
                    <button
                      type="button"
                      aria-label="One more"
                      disabled={typed === null || typed >= MAX_PEOPLE}
                      onClick={() => changeCount(String((typed ?? 0) + 1))}
                      className={stepClass}
                    >
                      <Icon name="add" className="size-4.5" />
                    </button>
                  </span>
                </div>
                {problem && <FieldError id={`${fieldId}-note`}>{problem}</FieldError>}
              </div>
            )}
            <button
              type="submit"
              className={`bg-main text-card hover:bg-heading focus-visible:outline-main rounded-lg px-8 py-3.5 text-[15px] leading-5 font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.99] disabled:opacity-70 md:min-h-15.5 ${status === "coming" ? "" : "md:flex-1"}`}
            >
              {pending ? "Sending…" : "Send reply"}
            </button>
          </div>
        )}
      </fieldset>
      <p role="status" className="text-bronze text-sm leading-[22px] not-empty:mt-3">
        {isUnsent &&
          !pending &&
          !error &&
          "Press “Send reply” so the family gets your answer."}
      </p>
      {error && (
        <div className="mt-4 -mb-6">
          <ErrorBanner>{error}</ErrorBanner>
        </div>
      )}
      {reply && (
        <button
          type="button"
          disabled={pending}
          onClick={onKeep}
          className="text-muted hover:text-heading mt-2 py-2 text-[15px] leading-5 font-semibold underline underline-offset-4"
        >
          {hasNewReply ? "Keep that reply" : "Keep my earlier reply"}
        </button>
      )}
    </form>
  );
}
