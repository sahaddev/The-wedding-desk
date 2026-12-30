"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError } from "@/lib/result";
import { QuestionDialog } from "../../../question-dialog";
import { send } from "../../../send";
import { deleteEventAction } from "../actions";

/** The Delete button, and the question it asks first. */
export function DeleteEvent({
  weddingId,
  eventId,
  name,
  isWedding,
}: {
  weddingId: string;
  eventId: string;
  name: string;
  isWedding: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const router = useRouter();

  function remove() {
    if (!mayStart()) return;
    setError(null);
    startTransition(async () => {
      const result = await send(() => deleteEventAction(weddingId, eventId));
      if (result.ok) return router.replace(`/weddings/${weddingId}/events`);
      startTransition(() => setError(result.error));
    });
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
        className="text-muted hover:text-error-deep rounded-lg px-4 py-3.5 text-[15px] leading-5 font-semibold transition-colors"
      >
        Delete
      </button>
      <QuestionDialog
        ref={dialog}
        title={`Delete ${name}?`}
        stay="Keep event"
        goOn={pending ? "Deleting…" : "Delete event"}
        onGoOn={remove}
        onClose={() => setError(null)}
        pending={pending}
        error={error}
      >
        This can&apos;t be undone. Tasks linked to it stay in your list.
        {isWedding && " Your wedding's own date, time and venue stay as they are."}
      </QuestionDialog>
    </>
  );
}
