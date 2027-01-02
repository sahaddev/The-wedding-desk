"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState, useTransition } from "react";
import { ErrorBanner, SaveErrorBanner } from "@/app/(auth)/form-parts";
import { ChoosePhotos } from "@/app/_photos/choose-photos";
import { usePhotoList } from "@/app/_photos/use-photo-list";
import { type Uploads, useUploads } from "@/app/_photos/use-uploads";
import { PhotoViewer } from "@/app/_photos/viewer";
import { useOneAtATime } from "@/app/one-at-a-time";
import { useUnsaved } from "@/app/unsaved";
import type { ActionError, Result } from "@/lib/result";
import {
  type AlbumPart,
  type Photo,
  type PhotoList,
  type Storage,
  TEAM_PAGE,
} from "@/modules/photos/types";
import { QuestionDialog } from "../../../question-dialog";
import { send } from "../../../send";
import { UnsavedGuard } from "../../../unsaved-guard";
import { buttonClass } from "../../button-class";
import { EmptyList } from "../../empty-list";
import { Icon } from "../../icons";
import {
  approveAllPhotosAction,
  approvePhotosAction,
  deletePhotosAction,
  getAlbumPhotosAction,
  getPhotoDownloadAction,
} from "../actions";
import { QrButton } from "../qr-panel";
import { isFull, StorageFull } from "../storage-bar";

type Props = {
  weddingId: string;
  eventId: string;
  couple: string;
  part: AlbumPart;
  album: {
    name: string;
    qrLink: string;
    count: number;
    waiting: number;
    first: PhotoList;
    storage: Storage;
  };
  /** When the server read this list. */
  seenAt: string;
};

const inPhotos = (count: number) => (count === 1 ? "1 photo" : `${count} photos`);

/** One event's album: its photos, the ones that wait, and adding more. */
export function AlbumBoard(props: Props) {
  const { weddingId, eventId, couple, part, album } = props;
  const { name, qrLink, count, waiting, storage } = album;
  const router = useRouter();
  const uploads = useUploads({ weddingId, eventId });
  const { isSending, done, add, send: upload } = uploads;
  const page = `/weddings/${weddingId}/photos/${eventId}`;

  // Shows the new photos once the whole batch has arrived.
  const wasSending = useRef(false);
  useEffect(() => {
    const hasEnded = wasSending.current && !isSending;
    wasSending.current = isSending;
    if (hasEnded && done > 0) router.refresh();
  }, [isSending, done, router]);

  const uploadButton = (
    <ChoosePhotos
      onChoose={(files) => {
        if (!isSending) uploads.forget(({ state }) => state === "done");
        upload(add(files));
      }}
      className={`${buttonClass("primary")} max-md:grow`}
    >
      <Icon name="upload" className="size-4.5" />
      Upload photos
    </ChoosePhotos>
  );

  const tab = (to: AlbumPart, href: string, label: string) => (
    <Link
      href={href}
      prefetch={false}
      replace
      scroll={false}
      aria-current={part === to ? "page" : undefined}
      className={`-mb-px border-b-2 py-3 text-[15px] leading-6 whitespace-nowrap transition-colors ${part === to ? "border-main text-heading font-semibold" : "text-muted hover:text-heading border-transparent font-medium"}`}
    >
      {label}
    </Link>
  );

  return (
    <>
      <UnsavedGuard
        when={isSending}
        title="Stop uploading?"
        stay="Stay here"
        goOn="Leave"
        onLeave={uploads.stop}
      >
        Photos that haven’t finished won’t be added to the album.
      </UnsavedGuard>
      <div className="mt-1 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h1 className="text-heading min-w-0 font-serif text-[32px] leading-10 text-balance wrap-anywhere lg:text-[44px] lg:leading-[52px]">
          {name}
        </h1>
        <div className="flex shrink-0 gap-2.5 md:flex-row-reverse">
          {uploadButton}
          <QrButton
            weddingId={weddingId}
            eventId={eventId}
            eventName={name}
            couple={couple}
            link={qrLink}
            className={buttonClass("row")}
          />
        </div>
      </div>
      {isFull(storage) && <StorageFull limitBytes={storage.limitBytes} />}
      <UploadProgress uploads={uploads} />

      <nav
        aria-label="Parts of the album"
        className="border-line/60 mt-5 flex gap-6 overflow-x-auto overflow-y-hidden border-b [scrollbar-width:none]"
      >
        {tab("approved", page, `In the album (${count.toLocaleString("en-IN")})`)}
        {tab(
          "pending",
          `${page}?show=waiting`,
          `Waiting for approval (${waiting.toLocaleString("en-IN")})`,
        )}
      </nav>
      <Photos key={part} {...props} />
    </>
  );
}

function UploadProgress({
  uploads: { items, problem, isSending, done, failed, send: upload, forget },
}: {
  uploads: Uploads;
}) {
  if (items.length === 0) return null;
  const total = items.length;
  const share = items.reduce((sum, { progress }) => sum + progress, 0) / total;
  const broken = items.filter(({ state }) => state === "failed");
  const canRetry = broken.filter(({ isUnreadable }) => !isUnreadable);
  return (
    <section
      aria-label="Uploading"
      className="bg-card border-line mt-6 rounded-xl border p-5"
    >
      <div className="flex items-center justify-between gap-4">
        <p role="status" className="text-heading font-semibold">
          {done} of {total} uploaded
        </p>
        {!isSending && (
          <button
            type="button"
            aria-label="Close this message"
            onClick={() => forget(() => true)}
            className="text-muted hover:text-heading -my-2 -mr-2 flex size-11 items-center justify-center rounded-lg transition-colors"
          >
            <Icon name="close" />
          </button>
        )}
      </div>
      <div className="bg-chip mt-3 h-1.5 overflow-hidden rounded-full">
        <div
          style={{ width: `${share * 100}%` }}
          className="bg-main h-full rounded-full transition-[width]"
        />
      </div>
      {isSending && (
        <p className="text-muted mt-3 text-sm">
          Keep this page open until it’s finished.
        </p>
      )}
      {!isSending && failed > 0 && (
        <div className="mt-4">
          {problem ? (
            <SaveErrorBanner error={problem} />
          ) : (
            <ErrorBanner>
              {inPhotos(failed)} couldn’t be uploaded:{" "}
              <span className="wrap-anywhere">
                {broken
                  .slice(0, 3)
                  .map(({ name }) => name)
                  .join(", ")}
                {failed > 3 && ` and ${failed - 3} more`}
              </span>
              .{" "}
              {canRetry.length === 0 &&
                `${failed === 1 ? "It" : "They"} can’t be opened here. Try a JPG or PNG.`}
            </ErrorBanner>
          )}
          {canRetry.length > 0 && (
            <button
              type="button"
              onClick={() => upload(canRetry.map(({ id }) => id))}
              className={`${buttonClass("row")} -mt-2`}
            >
              <Icon name="again" className="size-4.5" />
              Try again
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function Photos({ weddingId, eventId, part, album, seenAt }: Props) {
  const { photos, total, remove, showMore, refreshLinks, pending, error } = usePhotoList(
    album.first,
    (range) => getAlbumPhotosAction(weddingId, { eventId, part, ...range }),
    TEAM_PAGE,
  );
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<ActionError | null>(null);
  // The question shows its own problems.
  const [isAsking, setIsAsking] = useState(false);
  const [toDelete, setToDelete] = useState<string[]>([]);
  const [news, setNews] = useState("");
  const [isChanging, startChange] = useTransition();
  const mayStart = useOneAtATime(isChanging);
  const question = useRef<HTMLDialogElement>(null);
  const isWaiting = part === "pending";

  // Someone else may have approved or deleted a chosen photo.
  const ids = photos.filter(({ id }) => chosen.has(id)).map(({ id }) => id);
  useUnsaved(ids.length > 0); // so coming back to this tab doesn't move photos meanwhile

  const openIndex = photos.findIndex(({ id }) => id === open);

  function run(
    work: () => Promise<Result<{ count: number }>>,
    toNews: (count: number) => string,
    changed: string[] = [],
  ) {
    if (!mayStart()) return;
    setSaveError(null);
    startChange(async () => {
      const result = await send(work);
      if (result.ok) question.current?.close();
      startChange(() => {
        if (!result.ok) return setSaveError(result.error);
        // The full screen goes on to the next photo, or back to the last one.
        // Meanwhile it may have been closed, or moved to another photo, and stays so.
        setOpen((now) => {
          if (now === null || !changed.includes(now)) return now;
          const at = photos.findIndex(({ id }) => id === now);
          return (photos[at + 1] ?? photos[at - 1])?.id ?? null;
        });
        remove(changed);
        setNews(toNews(result.data.count));
      });
    });
  }

  const approve = (photoIds: string[]) =>
    run(
      () => approvePhotosAction(weddingId, { photoIds }),
      (count) => `${inPhotos(count)} approved.`,
      photoIds,
    );

  function askToDelete(photoIds: string[]) {
    setSaveError(null);
    setToDelete(photoIds);
    setIsAsking(true);
    question.current?.showModal();
  }

  const toggle = (id: string) => {
    setNews("");
    setChosen((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  if (total === 0) {
    return (
      <EmptyList
        icon="photos"
        title={isWaiting ? "Nothing is waiting" : "No photos yet"}
        text={
          isWaiting
            ? "Photos that guests add with the QR code come here first. Families see them after you approve them."
            : "Upload your own, or share the QR code so guests can add theirs."
        }
      >
        <p role="status" className="text-main text-sm font-medium">
          {news}
        </p>
      </EmptyList>
    );
  }

  return (
    <>
      <div className="mt-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-muted text-[15px] leading-6">
          {news ||
            (isWaiting
              ? "Only your team sees these. Tap a photo to see it larger."
              : "Families invited to this event see these photos.")}
        </p>
        {isWaiting && (
          <button
            type="button"
            disabled={isChanging}
            onClick={() =>
              run(
                () => approveAllPhotosAction(weddingId, { eventId, seenAt }),
                (count) => `${inPhotos(count)} approved.`,
              )
            }
            className="bg-gold-light text-heading hover:bg-gold focus-visible:outline-main flex items-center gap-2 rounded-lg px-4 py-2.5 text-[15px] leading-5 font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-70"
          >
            <Icon name="check" className="size-4.5" />
            Approve all {total > 1 && total.toLocaleString("en-IN")}
          </button>
        )}
      </div>
      {saveError && !isAsking && (
        <div className="mt-3">
          <SaveErrorBanner error={saveError} />
        </div>
      )}
      <ul className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-4 md:gap-4">
        {photos.map((photo, index) => (
          <Tile
            key={photo.id}
            photo={photo}
            number={index + 1}
            isChosen={chosen.has(photo.id)}
            onToggle={() => toggle(photo.id)}
            onOpen={() => {
              setSaveError(null);
              setOpen(photo.id);
            }}
            onBroken={refreshLinks}
          />
        ))}
      </ul>
      {error && (
        <div className="mt-5 *:mb-0">
          <SaveErrorBanner error={error} />
        </div>
      )}
      {photos.length < total && (
        <button
          type="button"
          onClick={showMore}
          disabled={pending}
          className={`${buttonClass("row")} mx-auto mt-6 disabled:opacity-70`}
        >
          {pending ? "Loading…" : "Show more"}
        </button>
      )}

      {ids.length > 0 && (
        <SelectionBar count={ids.length} onClear={() => setChosen(new Set())}>
          {isWaiting && (
            <button
              type="button"
              disabled={isChanging}
              onClick={() => approve(ids)}
              className={`${buttonClass("primary")} !py-2.5`}
            >
              <Icon name="check" className="size-4.5" />
              Approve
            </button>
          )}
          <button
            type="button"
            disabled={isChanging}
            onClick={() => askToDelete(ids)}
            className="text-error-deep hover:bg-error-light/60 focus-visible:outline-main flex items-center gap-2 rounded-lg px-4 py-2.5 text-[15px] leading-5 font-semibold transition focus-visible:outline-2"
          >
            <Icon name="trash" className="size-4.5" />
            Delete
          </button>
        </SelectionBar>
      )}

      <QuestionDialog
        ref={question}
        title={`Delete ${inPhotos(toDelete.length)}?`}
        stay="Cancel"
        goOn={isChanging ? "Deleting…" : "Delete"}
        onGoOn={() =>
          run(
            () => deletePhotosAction(weddingId, { photoIds: toDelete }),
            (count) => `${inPhotos(count)} deleted.`,
            toDelete,
          )
        }
        onClose={() => {
          setIsAsking(false);
          setSaveError(null);
        }}
        pending={isChanging}
        error={saveError}
      >
        {isWaiting
          ? `${toDelete.length === 1 ? "It" : "They"} won’t be added to the album, and this can’t be undone.`
          : `Families will no longer see ${toDelete.length === 1 ? "it" : "them"}, and this can’t be undone.`}
      </QuestionDialog>

      {open !== null && (
        <PhotoViewer
          photos={photos}
          total={total}
          index={openIndex}
          title={album.name}
          onMove={(index) => {
            setSaveError(null);
            setOpen(photos[index]?.id ?? null);
            if (photos.length < total && index >= photos.length - 3) showMore();
          }}
          onClose={() => setOpen(null)}
          onBroken={refreshLinks}
          getDownload={(photoId) => getPhotoDownloadAction(weddingId, photoId)}
          problem={isAsking ? undefined : saveError?.message}
        >
          {isWaiting && (
            <button
              type="button"
              disabled={isChanging}
              onClick={() => approve([open])}
              className={`${viewerButton} bg-gold-light text-heading hover:bg-gold`}
            >
              <Icon name="check" className="size-4.5" />
              Approve
            </button>
          )}
          <button
            type="button"
            disabled={isChanging}
            onClick={() => askToDelete([open])}
            className={`${viewerButton} border-card/25 bg-card/10 hover:bg-card/25 border`}
          >
            <Icon name="trash" className="size-4.5" />
            Delete
          </button>
        </PhotoViewer>
      )}
    </>
  );
}

const viewerButton =
  "focus-visible:outline-card flex items-center justify-center gap-2 rounded-lg px-6 py-3 text-[15px] leading-5 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-70";

function Tile({
  photo,
  number,
  isChosen,
  onToggle,
  onOpen,
  onBroken,
}: {
  photo: Photo;
  number: number;
  isChosen: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onBroken: () => void;
}) {
  return (
    <li
      className={`relative aspect-square overflow-hidden rounded-lg md:aspect-[4/5] ${isChosen ? "ring-main ring-3" : ""}`}
    >
      <button
        type="button"
        aria-label={`Open photo ${number}`}
        onClick={onOpen}
        className="focus-visible:outline-main bg-section block size-full focus-visible:outline-3 focus-visible:-outline-offset-3"
      >
        <Image
          src={photo.thumbnailUrl}
          alt=""
          width={photo.width}
          height={photo.height}
          unoptimized
          loading={number <= 8 ? "eager" : "lazy"}
          onError={onBroken}
          className="size-full object-cover"
        />
      </button>
      {/* Larger than it looks, so a thumb can hit it. */}
      <label className="absolute top-0 left-0 flex size-11 cursor-pointer items-center justify-center">
        <input
          type="checkbox"
          checked={isChosen}
          onChange={onToggle}
          aria-label={`Select photo ${number}`}
          className="peer sr-only"
        />
        <span
          className={`peer-focus-visible:outline-main flex size-6 items-center justify-center rounded-md border-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 ${isChosen ? "border-main bg-main text-card" : "border-card bg-body/25 text-transparent"}`}
        >
          <Icon name="check" className="size-4" />
        </span>
      </label>
    </li>
  );
}

const SelectionBar = ({
  count,
  onClear,
  children,
}: {
  count: number;
  onClear: () => void;
  children: ReactNode;
}) => (
  <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center md:bottom-6 lg:left-60">
    <div className="bg-card border-line shadow-soft pointer-events-auto flex items-center gap-2 border p-3 max-md:w-full max-md:border-x-0 max-md:border-b-0 md:rounded-xl md:px-4">
      <button
        type="button"
        aria-label="Clear the selection"
        onClick={onClear}
        className="text-muted hover:text-heading flex size-10 items-center justify-center rounded-lg transition-colors"
      >
        <Icon name="close" />
      </button>
      <p
        role="status"
        className="text-heading mr-auto pr-3 font-medium whitespace-nowrap"
      >
        {count} selected
      </p>
      {children}
    </div>
  </div>
);
