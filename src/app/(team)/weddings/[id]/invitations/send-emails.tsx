"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useRef, useState } from "react";
import { SaveErrorBanner } from "@/app/(auth)/form-parts";
import type { ActionError } from "@/lib/result";
import type { Invitation } from "@/modules/invitations/types";
import { QuestionDialog } from "../../question-dialog";
import { send } from "../../send";
import { UnsavedGuard } from "../../unsaved-guard";
import { Icon } from "../icons";
import { Notice } from "../notice";
import { sendInRoundAction } from "./actions";

/** One family's email, as it was when the person pressed the button. */
type Letter = { id: string; email: string; version: string };

type Round =
  | { step: "sending"; at: number; of: number }
  | {
      step: "done";
      sent: number;
      failed: Letter[];
      /** Someone else sent or changed these meanwhile. */
      skipped: number;
      /** Today's limit is reached, so trying again is no use. */
      isLimited: boolean;
      /** Why the round stopped early, if it did. */
      error: ActionError | null;
    };

const families = (count: number) => (count === 1 ? "1 family" : `${count} families`);

const dialogClass =
  "bg-card shadow-soft backdrop:bg-body/40 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl p-6 text-left md:p-8";
const dialogButtonClass =
  "rounded-lg px-6 py-3 text-[15px] leading-5 font-semibold transition active:scale-[0.99]";

/**
 * Emails every family that hasn't had its invitation, one after the other. Each email is
 * a request of its own, so closing the page only leaves the rest unsent.
 */
export function SendEmails({
  weddingId,
  families: unsent,
  hasEmails,
  onLimit,
  onNews,
  children,
}: {
  weddingId: string;
  families: Invitation[];
  /** Whether any family has an email address. */
  hasEmails: boolean;
  /** With how many are still waiting, or 0 when a new round starts. */
  onLimit: (waiting: number) => void;
  /** For screen readers. */
  onNews: (message: string) => void;
  /** The button beside it on a wide screen. */
  children: ReactNode;
}) {
  const question = useRef<HTMLDialogElement>(null);
  const progress = useRef<HTMLDialogElement>(null);
  const isBusy = useRef(false);
  const [round, setRound] = useState<Round | null>(null);
  const router = useRouter();
  const count = unsent.length;
  const isSending = round?.step === "sending";

  async function start(letters: Letter[]) {
    if (isBusy.current || letters.length === 0) return;
    isBusy.current = true;
    onLimit(0);
    question.current?.close();
    setRound({ step: "sending", at: 1, of: letters.length });
    if (!progress.current?.open) progress.current?.showModal();

    const failed: Letter[] = [];
    let sent = 0;
    let skipped = 0;
    let waiting = 0;
    let error: ActionError | null = null;
    for (const [index, { id, email, version }] of letters.entries()) {
      setRound({ step: "sending", at: index + 1, of: letters.length });
      const result = await send(() =>
        sendInRoundAction(weddingId, id, { email, version }),
      );
      if (result.ok) {
        const { outcome } = result.data;
        if (outcome === "sent") sent++;
        else if (outcome === "limit") {
          waiting = letters.length - index;
          break;
        } else failed.push({ id, email, version: result.data.version });
      } else if (["CONFLICT", "NOT_FOUND"].includes(result.error.code)) skipped++;
      else if (result.error.code === "TOO_MANY_REQUESTS") {
        failed.push({ id, email, version });
      } else {
        // No connection, or the login has ended. The rest would fail too.
        error = result.error;
        break;
      }
    }
    isBusy.current = false;
    router.refresh();
    onLimit(waiting);
    if (waiting > 0 && failed.length === 0) {
      setRound(null);
      progress.current?.close();
      onNews(sent > 0 ? `${sent} sent` : "");
      return;
    }
    setRound({ step: "done", sent, failed, skipped, isLimited: waiting > 0, error });
  }

  return (
    <div className="max-md:bg-card max-md:border-line max-md:shadow-soft flex flex-col gap-2 max-md:w-full max-md:flex-row-reverse max-md:items-center max-md:justify-between max-md:gap-4 max-md:rounded-xl max-md:border max-md:p-4 md:items-end">
      <div className="flex shrink-0 gap-3">
        <div className="max-md:hidden">{children}</div>
        {count > 0 && (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => question.current?.showModal()}
            className="bg-main text-card hover:bg-heading focus-visible:outline-main flex shrink-0 items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[15px] leading-5 font-semibold tracking-[0.01em] transition focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.98] max-md:px-5"
          >
            <Icon name="invitations" className="size-4.5" />
            Send emails
          </button>
        )}
      </div>
      <p className="text-muted text-sm leading-5 max-md:text-[15px] md:text-right">
        {count > 0
          ? `${families(count)} ${count === 1 ? "hasn’t" : "haven’t"} been emailed yet`
          : hasEmails
            ? "Every family with an email address has been emailed"
            : "Add a family’s email address to send its invitation by email"}
      </p>

      <QuestionDialog
        ref={question}
        title={
          count === 1
            ? "Send the invitation to 1 family?"
            : `Send invitations to ${families(count)}?`
        }
        stay="Cancel"
        goOn="Send emails"
        onGoOn={() =>
          start(
            unsent.flatMap(({ id, email, emailStatus }) =>
              email ? [{ id, email, version: emailStatus.version }] : [],
            ),
          )
        }
        isHarmless
      >
        Families without an email address are skipped. You can still share their link
        yourself.
      </QuestionDialog>

      <dialog
        ref={progress}
        aria-label="Sending invitations"
        // Escape would hide a round that goes on.
        onCancel={(event) => isBusy.current && event.preventDefault()}
        onClose={() => {
          if (isBusy.current) progress.current?.showModal();
          else setRound(null);
        }}
        className={dialogClass}
      >
        {round?.step === "sending" && (
          <>
            <h2 className="text-heading font-serif text-2xl leading-8">
              Sending {round.at} of {round.of}
            </h2>
            <div
              role="progressbar"
              aria-label="Invitations"
              aria-valuemin={0}
              aria-valuemax={round.of}
              aria-valuenow={round.at}
              className="bg-chip mt-4 h-2.5 overflow-hidden rounded-full"
            >
              <div
                className="bg-main h-full rounded-full transition-[width]"
                style={{ width: `${(round.at / round.of) * 100}%` }}
              />
            </div>
            <p className="text-muted mt-3 text-sm leading-[22px]">
              Keep this page open until it has finished.
            </p>
          </>
        )}
        {round?.step === "done" && (
          <>
            <h2 role="status" className="text-heading font-serif text-2xl leading-8">
              {[
                (round.sent > 0 || round.failed.length === 0) && `${round.sent} sent`,
                round.failed.length > 0 && `${round.failed.length} couldn’t be sent`,
              ]
                .filter(Boolean)
                .join(", ")}
            </h2>
            {round.skipped > 0 && (
              <p className="text-muted mt-2">
                {families(round.skipped)} {round.skipped === 1 ? "was" : "were"} skipped,
                because someone else has just sent or changed{" "}
                {round.skipped === 1 ? "it" : "them"}.
              </p>
            )}
            {round.error && (
              <div className="mt-4 -mb-6">
                <SaveErrorBanner error={round.error} />
              </div>
            )}
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                autoFocus
                onClick={() => progress.current?.close()}
                className={`border-line text-heading hover:border-heading border ${dialogButtonClass}`}
              >
                Close
              </button>
              {round.failed.length > 0 && !round.error && !round.isLimited && (
                <button
                  type="button"
                  onClick={() => start(round.failed)}
                  className={`bg-main text-card hover:bg-heading ${dialogButtonClass}`}
                >
                  Try again
                </button>
              )}
            </div>
          </>
        )}
      </dialog>
      <UnsavedGuard
        when={isSending}
        title="Stop sending?"
        stay="Keep sending"
        goOn="Stop and leave"
      >
        The families that haven’t been emailed yet won’t be. You can send the rest later.
      </UnsavedGuard>
    </div>
  );
}

/** Says that today's emails are used up. */
export function LimitNotice({
  waiting,
  onClose,
}: {
  waiting: number;
  onClose: () => void;
}) {
  return (
    <div className="mt-6 -mb-2">
      <Notice onClose={onClose}>
        <p>
          Today’s email limit is reached.{" "}
          {waiting === 1 ? "1 invitation is" : `${waiting} invitations are`} waiting.
          Please send {waiting === 1 ? "it" : "them"} tomorrow.
        </p>
      </Notice>
    </div>
  );
}
