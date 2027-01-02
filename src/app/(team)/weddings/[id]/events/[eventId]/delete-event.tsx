"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { useOneAtATime } from "@/app/one-at-a-time";
import { hasUnsaved } from "@/app/unsaved";
import type { ActionError } from "@/lib/result";
import { QuestionDialog } from "../../../question-dialog";
import { send } from "../../../send";
import { useStillOpen } from "../../use-still-open";
import { deleteEventAction } from "../actions";

/** The Delete button, and the question it asks first. */
export function DeleteEvent({
  weddingId,
  eventId,
  name,
  isWedding,
  invited: { families, replies },
}: {
  weddingId: string;
  eventId: string;
  name: string;
  isWedding: boolean;
  invited: { families: number; replies: number };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const isStillOpen = useStillOpen("pathname");
  const router = useRouter();

  function remove() {
    if (!mayStart()) return;
    setError(null);
    startTransition(async () => {
      const result = await send(() =>
        deleteEventAction(weddingId, eventId, { seenReplies: replies }),
      );
      if (result.ok) {
        // The page they went to may still list it.
        if (!isStillOpen()) return hasUnsaved() ? undefined : router.refresh();
        return router.replace(`/weddings/${weddingId}/events`);
      }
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
        {families > 0 && (
          <span className="text-error-deep mt-2 block">
            {families === 1
              ? "1 family is invited to it. It will disappear from their invitation"
              : `${families} families are invited to it. It will disappear from their invitations`}
            {replies > 0 &&
              `, and ${replies === 1 ? "1 reply" : `${replies} replies`} will be lost`}
            .
          </span>
        )}
      </QuestionDialog>
    </>
  );
}
