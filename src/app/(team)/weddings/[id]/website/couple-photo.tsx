"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ErrorBanner, SaveErrorBanner } from "@/app/(auth)/form-parts";
import { ChoosePhotos } from "@/app/_photos/choose-photos";
import type { Uploads } from "@/app/_photos/use-uploads";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError } from "@/lib/result";
import type { WebsiteSettings } from "@/modules/weddings/website-types";
import { QuestionDialog } from "../../question-dialog";
import { send } from "../../send";
import { buttonClass } from "../button-class";
import { Icon } from "../icons";
import { removeCouplePhotoAction } from "./actions";

/** Adds, changes or removes the photo of the couple. Each takes effect straight away. */
export function CouplePhotoCard({
  uploads,
  saved: { couplePhotoUrl, isPublished },
  weddingId,
}: {
  uploads: Uploads;
  saved: WebsiteSettings;
  weddingId: string;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const { items, problem, isSending, done, send: upload, add, forget } = uploads;
  const current = items.at(-1);

  useEffect(() => {
    if (done === 0) return;
    forget(({ state }) => state === "done");
    router.refresh();
  }, [done, forget, router]);

  function choose([file]: File[]) {
    if (!file) return;
    forget(() => true);
    upload(add([file]));
  }

  function remove() {
    if (!mayStart()) return;
    setError(null);
    startTransition(async () => {
      const result = await send(() => removeCouplePhotoAction(weddingId));
      if (result.ok) dialog.current?.close();
      else startTransition(() => setError(result.error));
    });
  }

  const percent = Math.round((current?.progress ?? 0) * 100);
  const chooseClass = `${buttonClass("row")} disabled:opacity-70`;
  return (
    <div>
      {current?.state === "failed" &&
        (problem ? (
          <SaveErrorBanner error={problem} />
        ) : (
          <ErrorBanner>{current.message}.</ErrorBanner>
        ))}
      {couplePhotoUrl ? (
        <div className="flex items-center gap-5">
          <Image
            src={couplePhotoUrl}
            alt="The two of you"
            width={96}
            height={128}
            unoptimized
            className="bg-section h-32 w-24 shrink-0 rounded-lg object-cover object-[50%_30%]"
          />
          <div className="flex flex-wrap gap-2">
            <ChoosePhotos
              one
              onChoose={choose}
              disabled={isSending}
              className={chooseClass}
            >
              {isSending ? `Uploading… ${percent}%` : "Change photo"}
            </ChoosePhotos>
            <button
              type="button"
              disabled={isSending}
              onClick={() => {
                setError(null);
                dialog.current?.showModal();
              }}
              className="text-error-deep hover:bg-error-light/50 focus-visible:outline-main rounded-lg px-4 py-2.5 text-[15px] leading-5 font-semibold transition focus-visible:outline-2 disabled:opacity-70"
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-section border-line flex flex-col items-center gap-3 rounded-xl border border-dashed px-5 py-8 text-center">
          <Icon name="addPhoto" className="text-main size-7" />
          <p className="text-muted">Add a photo of the two of you</p>
          <ChoosePhotos
            one
            onChoose={choose}
            disabled={isSending}
            className={`${chooseClass} bg-card`}
          >
            <Icon name="upload" className="size-4.5" />
            {isSending ? `Uploading… ${percent}%` : "Upload photo"}
          </ChoosePhotos>
        </div>
      )}
      <QuestionDialog
        ref={dialog}
        title="Remove this photo?"
        stay="Keep it"
        goOn={pending ? "Removing…" : "Remove photo"}
        onGoOn={remove}
        pending={pending}
        error={error}
      >
        {isPublished
          ? "It disappears from your website and your families’ invitations straight away. Your initials show instead."
          : "It disappears from your families’ invitations straight away. Your initials show instead."}
      </QuestionDialog>
    </div>
  );
}
