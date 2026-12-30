"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError } from "@/lib/result";
import { QuestionDialog } from "../question-dialog";
import { send } from "../send";
import { leaveWeddingAction } from "./team/actions";

/** In the menu of managers, who don't have the Team page. */
export function LeaveButton({
  weddingId,
  className,
}: {
  weddingId: string;
  className: string;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAsking(true)} className={className}>
        Leave this wedding
      </button>
      {asking && <LeaveQuestion weddingId={weddingId} onClose={() => setAsking(false)} />}
    </>
  );
}

/** Asks someone who is leaving a wedding's team themselves. */
export function LeaveQuestion({
  weddingId,
  isCreator = false,
  onClose,
}: {
  weddingId: string;
  /** Being added again doesn't make someone the creator again, so they are warned. */
  isCreator?: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  function leave() {
    if (!mayStart()) return;
    setError(null);
    startTransition(async () => {
      // When it works, this opens another page instead of answering.
      const result = await send(() => leaveWeddingAction(weddingId));
      startTransition(() => {
        if (!result.ok) setError(result.error);
      });
    });
  }

  return (
    <QuestionDialog
      ref={dialog}
      title="Leave this wedding’s team?"
      stay="Stay"
      goOn={pending ? "Leaving…" : "Leave"}
      onGoOn={leave}
      onClose={onClose}
      pending={pending}
      error={error}
    >
      {isCreator && (
        <strong className="text-body mb-3 block font-semibold">
          You created this wedding, so only you can remove a wrong bride or groom. Once
          you leave, nobody can, even if you’re added again.
        </strong>
      )}
      You’ll lose access straight away. Only the team can add you again.
    </QuestionDialog>
  );
}
