"use client";

import Link from "next/link";
import { type ComponentProps, useRef, useState, useTransition } from "react";
import { SaveErrorBanner } from "@/app/(auth)/form-parts";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError } from "@/lib/result";
import { spellEmailStatus } from "@/modules/invitations/summary";
import type { Invitation, SendOutcome } from "@/modules/invitations/types";
import { QuestionDialog } from "../../question-dialog";
import { send } from "../../send";
import { buttonClass } from "../button-class";
import { Icon } from "../icons";
import { useStillOpen } from "../use-still-open";
import { sendInvitationAction } from "./actions";

const PROBLEMS: Record<Exclude<SendOutcome, "sent">, string> = {
  failed:
    "The email couldn’t be sent. Check the address, then try again, or share their link yourself.",
  unsure:
    "We couldn’t find out if the email was sent. If you try again today, they won’t get it twice.",
  limit:
    "Today’s email limit is reached, so nothing was sent. Please send it tomorrow, or share their link yourself.",
  month_limit:
    "This month’s email limit is reached, so nothing was sent. You can still share their link yourself.",
};

/** A family's address, and the button that emails its invitation. */
export function EmailCard({
  weddingId,
  family,
  editLink,
  onNews,
}: {
  weddingId: string;
  family: Invitation;
  editLink: ComponentProps<typeof Link>;
  /** For screen readers. */
  onNews: (message: string) => void;
}) {
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const isStillOpen = useStillOpen();
  const question = useRef<HTMLDialogElement>(null);
  const { id, email, emailStatus } = family;
  const { state, version, isRetrySafe } = emailStatus;

  function sendIt() {
    if (!mayStart()) return;
    setError(null);
    startTransition(async () => {
      const result = await send(() =>
        sendInvitationAction(weddingId, id, { email, version }),
      );
      startTransition(() => {
        if (!isStillOpen()) return;
        question.current?.close();
        if (!result.ok) return setError(result.error);
        const { outcome } = result.data;
        if (outcome === "sent") onNews("Email sent");
        else setError({ code: "SERVER_ERROR", message: PROBLEMS[outcome] });
      });
    });
  }

  return (
    <section aria-labelledby="email-title" className="mt-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="email-title" className="text-body text-[15px] font-semibold">
          Email
        </h3>
        <p
          className={`text-sm ${state === "sent" ? "text-main" : ["failed", "unsure"].includes(state) ? "text-bronze" : "text-muted"}`}
        >
          {spellEmailStatus(emailStatus)}
        </p>
      </div>
      {email ? (
        <>
          <p className="bg-section border-line text-body mt-2 flex items-start gap-2.5 rounded-lg border px-4 py-3 text-[15px] leading-6">
            <Icon name="invitations" className="text-bronze mt-0.5 size-4.5" />
            <span className="min-w-0 select-all wrap-anywhere">{email}</span>
          </p>
          {error && (
            <div className="mt-4 -mb-2">
              <SaveErrorBanner error={error} />
            </div>
          )}
          <div className="mt-4 grid">
            <button
              type="button"
              aria-haspopup="dialog"
              disabled={pending || state === "sending"}
              onClick={() => question.current?.showModal()}
              className={`${buttonClass("outline")} disabled:opacity-70`}
            >
              <Icon name="send" className="size-4.5" />
              {state === "sent" || state === "unsure" ? "Send again" : "Send email"}
            </button>
          </div>
        </>
      ) : (
        <p className="text-muted mt-1.5">
          Add an email address to send the invitation and reminders by email.{" "}
          <Link
            {...editLink}
            className="text-main decoration-gold font-semibold underline underline-offset-4"
          >
            Add email
          </Link>
        </p>
      )}
      <QuestionDialog
        ref={question}
        title={`Send the invitation to ${email}?`}
        stay="Cancel"
        goOn={pending ? "Sending…" : "Send email"}
        onGoOn={sendIt}
        pending={pending}
        isHarmless
      >
        {state === "sent"
          ? `${spellEmailStatus(emailStatus)}. They will get the invitation again.`
          : !isRetrySafe
            ? "We don’t know if the last email reached them. If it did, they will get the invitation twice."
            : "They will get their private link, with the events they are invited to."}
      </QuestionDialog>
    </section>
  );
}
