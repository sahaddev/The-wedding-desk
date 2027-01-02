"use client";

import { useRef, useState, useTransition } from "react";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError, Result } from "@/lib/result";
import type { WebsiteDetails, WebsiteSettings } from "@/modules/weddings/website-types";
import { QuestionDialog } from "../../question-dialog";
import { send } from "../../send";
import { buttonClass } from "../button-class";
import { CopyButton } from "../copy-button";
import { Icon } from "../icons";
import { publishWebsiteAction, unpublishWebsiteAction } from "./actions";

/** Publishing, and what a published website offers. Each step asks first. */
export function PublishButtons({
  weddingId,
  saved,
  opened,
  hasChanges,
  onUnsaved,
}: {
  weddingId: string;
  saved: WebsiteSettings;
  /** The saved details that this page shows. */
  opened: WebsiteDetails;
  hasChanges: boolean;
  /** Publishing would leave out what was typed, so that has to be saved first. */
  onUnsaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const { isPublished } = saved;

  function run(work: () => Promise<Result<void>>) {
    if (!mayStart()) return;
    setError(null);
    startTransition(async () => {
      const result = await send(work);
      // Closed first, so the question doesn't change its words while it is still open.
      if (result.ok) dialog.current?.close();
      else startTransition(() => setError(result.error));
    });
  }

  const openQuestion = () => {
    if (!isPublished && hasChanges) return onUnsaved();
    setError(null);
    dialog.current?.showModal();
  };

  return (
    <>
      {isPublished && (
        <>
          <CopyButton text={saved.link} label="Copy the website’s link" look="row" />
          <a
            href={saved.link}
            target="_blank"
            rel="noopener"
            className={buttonClass("row")}
          >
            <Icon name="open" className="size-4.5" />
            View website
          </a>
        </>
      )}
      <button
        type="button"
        onClick={openQuestion}
        className={
          isPublished
            ? buttonClass("row")
            : `${buttonClass("primary")} min-w-28 !py-[11px]`
        }
      >
        {isPublished ? "Unpublish" : "Publish"}
      </button>
      {isPublished ? (
        <QuestionDialog
          key="unpublish"
          ref={dialog}
          title="Unpublish your website?"
          stay="Keep it published"
          goOn={pending ? "Unpublishing…" : "Unpublish"}
          onGoOn={() => run(() => unpublishWebsiteAction(weddingId))}
          pending={pending}
          error={error}
        >
          Nobody can open it until you publish it again. Your families’ private links and
          the live page keep working.
        </QuestionDialog>
      ) : (
        <QuestionDialog
          key="publish"
          ref={dialog}
          title="Publish your website?"
          stay="Cancel"
          goOn={pending ? "Publishing…" : "Publish"}
          onGoOn={() => run(() => publishWebsiteAction(weddingId, { opened }))}
          pending={pending}
          isHarmless
          error={error}
        >
          Anyone with the link can see your names, photo, wedding date, story and live
          stream. Event details stay private.
          <span className="mt-4 block">
            Check the address. You can’t change it while the website is published:
          </span>
          <span className="text-body mt-1 block font-semibold wrap-anywhere">
            {saved.link}
          </span>
        </QuestionDialog>
      )}
    </>
  );
}
