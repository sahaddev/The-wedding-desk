"use client";

import { useEffect, useRef, useState } from "react";
import { ErrorBanner } from "@/app/(auth)/form-parts";
import { UnsavedGuard } from "@/app/(team)/weddings/unsaved-guard";
import { Icon } from "@/app/(team)/weddings/[id]/icons";
import { ChoosePhotos } from "@/app/_photos/choose-photos";
import { type UploadItem, useUploads } from "@/app/_photos/use-uploads";
import { AlbumTitle, Message } from "./shell";

const primaryClass =
  "bg-main text-card hover:bg-heading focus-visible:outline-main flex w-full items-center justify-center gap-2 rounded-lg px-6 py-4 leading-6 font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2";
const outlineClass =
  "border-main/40 bg-card text-heading hover:border-heading focus-visible:outline-main flex w-full items-center justify-center gap-2 rounded-lg border px-6 py-3.5 leading-6 font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2";

const inPhotos = (count: number) => (count === 1 ? "1 photo" : `${count} photos`);

/** Choosing photos, sending them and a thank-you, for guests without an account. */
export function GuestUpload({
  token,
  couple,
  eventName,
  wasFull,
}: {
  token: string;
  couple: string;
  eventName: string;
  /** The album had no space when the page was opened. */
  wasFull: boolean;
}) {
  const uploads = useUploads({ uploadToken: token });
  const { items, problem, isSending, done, failed, add, send, forget } = uploads;
  const [step, setStep] = useState<"choose" | "send" | "thanks">("choose");
  const top = useRef<HTMLDivElement>(null);

  // The thank-you comes by itself, unless a photo needs another try.
  const isFinished = step === "send" && !isSending && failed === 0 && done > 0;
  const isEmpty = step === "send" && items.length === 0; // every photo was removed
  const shown = isFinished ? "thanks" : isEmpty ? "choose" : step;
  const canRetry = items
    .filter(({ state, isUnreadable }) => state === "failed" && !isUnreadable)
    .map(({ id }) => id);
  useEffect(() => {
    if (shown !== "choose") top.current?.scrollIntoView({ block: "start" });
  }, [shown]);

  function choose(files: File[]) {
    if (shown === "thanks") {
      forget(() => true);
      setStep("choose");
    }
    const added = add(files);
    if (shown === "send") send(added);
  }

  function start() {
    setStep("send");
    send(items.filter(({ state }) => state === "chosen").map(({ id }) => id));
  }

  const title = <AlbumTitle couple={couple} eventName={eventName} />;
  const isUnsent = shown === "choose" ? items.length > 0 : canRetry.length > 0;
  const guard = (
    <UnsavedGuard
      when={isSending || (isUnsent && !problem)}
      title={isSending ? "Stop uploading?" : "Leave without sending?"}
      stay="Stay here"
      goOn="Leave"
      onLeave={uploads.stop}
    >
      {isSending
        ? "Photos that haven’t finished won’t reach the family."
        : shown === "choose"
          ? "Your photos haven’t been sent yet. Press Upload to share them with the family."
          : "Some photos haven’t reached the family yet. You can try them again."}
    </UnsavedGuard>
  );

  if (problem?.code === "LINK_EXPIRED" && done === 0) {
    return (
      <Message icon="info" title="This QR code no longer works">
        Please ask the family for the new one.
      </Message>
    );
  }
  if (
    (wasFull && items.length === 0) ||
    (problem?.code === "STORAGE_FULL" && done === 0)
  ) {
    return (
      <>
        {title}
        <Message icon="warning" title="The album is full">
          It can’t take more photos right now. Please tell the family.
        </Message>
      </>
    );
  }

  if (shown === "thanks") {
    return (
      <div ref={top}>
        {title}
        <Message icon="check" title="Thank you!">
          The family will check your {done === 1 ? "photo" : "photos"} before{" "}
          {done === 1 ? "it is" : "they are"} shared.
        </Message>
        <ChoosePhotos onChoose={choose} className={primaryClass}>
          Add more photos
        </ChoosePhotos>
      </div>
    );
  }

  if (shown === "send") {
    const share = items.reduce((sum, { progress }) => sum + progress, 0) / items.length;
    return (
      <div ref={top}>
        {guard}
        {title}
        <section
          aria-label="Progress"
          className="bg-card border-line sticky top-3 z-5 mt-6 rounded-xl border p-5"
        >
          <div className="flex items-baseline justify-between gap-3">
            <p role="status" className="text-heading text-lg leading-6 font-semibold">
              {done} of {items.length} uploaded
            </p>
            {!isSending && failed > 0 && (
              <p className="text-error-deep text-sm font-medium">{failed} failed</p>
            )}
          </div>
          <div className="bg-chip mt-3 h-1.5 overflow-hidden rounded-full">
            <div
              style={{ width: `${share * 100}%` }}
              className="bg-main h-full rounded-full transition-[width]"
            />
          </div>
          {isSending && (
            <p className="text-muted mt-3 text-sm leading-5">
              Keep this page open until your photos finish uploading.
            </p>
          )}
        </section>
        {problem && (
          <div className="mt-5 *:mb-0">
            <ErrorBanner>{problem.message}</ErrorBanner>
          </div>
        )}
        <ul className="mt-5 space-y-3">
          {[...items]
            .sort((one, other) => rank(one) - rank(other))
            .map((item) => (
              <Row
                key={item.id}
                item={item}
                canRetry={!problem || problem.code === "SERVER_ERROR"}
                onRetry={() => send([item.id])}
                onRemove={() => forget(({ id }) => id === item.id)}
              />
            ))}
        </ul>
        {!isSending && (
          <div className="mt-6 space-y-3">
            {!problem && canRetry.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  send(
                    items.filter(({ state }) => state === "failed").map(({ id }) => id),
                  )
                }
                className={primaryClass}
              >
                <Icon name="again" />
                Try all {canRetry.length} again
              </button>
            )}
            {!problem && (
              <ChoosePhotos onChoose={choose} className={outlineClass}>
                <Icon name="addPhoto" />
                Add more photos
              </ChoosePhotos>
            )}
            {done > 0 && (
              <button
                type="button"
                onClick={() => setStep("thanks")}
                className={outlineClass}
              >
                Done
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <section className="border-line bg-section shadow-soft my-6 flex flex-col items-center rounded-t-full border px-6 pt-24 pb-10 text-center">
        <span aria-hidden className="bg-gold mb-6 h-px w-12" />
        {title}
        <span aria-hidden className="bg-line/60 my-7 h-px w-full" />
        <h2 className="text-body font-serif text-2xl leading-8">Share your photos</h2>
        <p className="text-muted mt-2 mb-7 text-balance">
          Choose photos from your phone to add to the celebration.
        </p>
        <ChoosePhotos onChoose={choose} className={primaryClass}>
          <Icon name="addPhoto" />
          Choose photos
        </ChoosePhotos>
      </section>
    );
  }

  return (
    <>
      {guard}
      {title}
      <h2 className="text-body mt-7 font-serif text-2xl leading-8">Share your photos</h2>
      <p role="status" className="text-muted mt-1">
        {inPhotos(items.length)} chosen
      </p>
      <ul className="mt-4 grid grid-cols-3 gap-2.5">
        {items.map(({ id, name, preview }, index) => (
          <li key={id} className="relative">
            <Preview src={preview} className="aspect-square w-full rounded-lg" />
            <button
              type="button"
              aria-label={`Remove photo ${index + 1}, ${name}`}
              onClick={() => forget((item) => item.id === id)}
              className="absolute top-0 right-0 flex size-11 items-center justify-center"
            >
              <span className="bg-card text-body flex size-7 items-center justify-center rounded-full shadow">
                <Icon name="close" className="size-4" />
              </span>
            </button>
          </li>
        ))}
        <li>
          <ChoosePhotos
            onChoose={choose}
            className="border-line bg-section text-muted hover:border-main focus-visible:outline-main flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed text-sm font-medium transition-colors focus-visible:outline-2"
          >
            <Icon name="add" />
            Add more
          </ChoosePhotos>
        </li>
      </ul>
      <div className="bg-page sticky bottom-0 z-5 mt-auto pt-6 pb-4">
        <p className="text-body mb-3 text-center text-[15px] leading-6 font-medium">
          Not sent yet. Press Upload to share {items.length === 1 ? "it" : "them"}.
        </p>
        <button type="button" onClick={start} className={primaryClass}>
          Upload {inPhotos(items.length)}
        </button>
      </div>
    </>
  );
}

/** Failed photos first, because they need something from the person. */
const rank = ({ state }: UploadItem) => (state === "failed" ? 0 : 1);

function Row({
  item: { name, preview, state, progress, message, isUnreadable },
  canRetry,
  onRetry,
  onRemove,
}: {
  item: UploadItem;
  canRetry: boolean;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const isFailed = state === "failed";
  const percent = Math.round(progress * 100);
  return (
    <li
      className={`bg-card flex items-center gap-3.5 rounded-xl border p-3 ${isFailed ? "border-error" : "border-line"}`}
    >
      <Preview src={preview} className="size-14 shrink-0 rounded-lg" />
      <div className="min-w-0 grow">
        <p className="text-body truncate text-[15px] leading-6 font-medium">{name}</p>
        {state === "sending" ? (
          <div className="mt-1.5 flex items-center gap-3">
            <div className="bg-chip h-1.5 grow overflow-hidden rounded-full">
              <div
                style={{ width: `${percent}%` }}
                className="bg-main h-full rounded-full transition-[width]"
              />
            </div>
            <span className="text-muted w-9 text-right text-sm">{percent}%</span>
          </div>
        ) : (
          <p
            className={`text-sm leading-5 ${isFailed ? "text-error-deep" : "text-muted"}`}
          >
            {isFailed ? message : state === "done" ? "Uploaded" : "Waiting"}
          </p>
        )}
      </div>
      {state === "done" && <Icon name="tasks" className="text-main size-6" />}
      {isFailed && (isUnreadable || canRetry) && (
        <button
          type="button"
          aria-label={isUnreadable ? `Remove ${name}` : `Try ${name} again`}
          onClick={isUnreadable ? onRemove : onRetry}
          className="bg-error-light text-error-deep hover:bg-error-light/70 focus-visible:outline-main flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition focus-visible:outline-2"
        >
          <Icon name={isUnreadable ? "close" : "again"} className="size-4" />
          {isUnreadable ? "Remove" : "Try again"}
        </button>
      )}
    </li>
  );
}

/** The photo on this device. Some kinds can't be shown before they are sent. */
function Preview({ src, className }: { src: string; className: string }) {
  const [isBroken, setIsBroken] = useState(false);
  return isBroken ? (
    <span className={`bg-chip text-muted flex items-center justify-center ${className}`}>
      <Icon name="photos" />
    </span>
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- a file on this device
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setIsBroken(true)}
      className={`bg-chip object-cover ${className}`}
    />
  );
}
