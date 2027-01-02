"use client";

import Image from "next/image";
import { type ReactNode, useEffect, useRef, useState, useTransition } from "react";
import { Icon, type IconName } from "@/app/(team)/weddings/[id]/icons";
import { send } from "@/app/(team)/weddings/send";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { Result } from "@/lib/result";
import type { Photo } from "@/modules/photos/types";

const roundClass =
  "border-card/25 bg-card/10 text-card hover:bg-card/25 focus-visible:outline-card flex size-12 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 disabled:invisible";

/** One photo on the whole screen, with the ones before and after it. */
export function PhotoViewer({
  photos,
  total,
  index,
  title,
  onMove,
  onClose,
  onBroken,
  getDownload,
  problem,
  children,
}: {
  photos: Photo[];
  /** Also counts photos that aren't loaded yet. */
  total: number;
  index: number;
  title: string;
  onMove: (index: number) => void;
  onClose: () => void;
  onBroken: () => void;
  getDownload: (photoId: string) => Promise<Result<string>>;
  /** What went wrong with one of the buttons in `children`. */
  problem?: string;
  /** More buttons for this photo. */
  children?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const touchedAt = useRef<number>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const photo = photos[index];

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  // Someone else may have deleted the last photo.
  useEffect(() => {
    if (!photo) dialog.current?.close();
  }, [photo]);

  function move(step: number) {
    const next = index + step;
    if (next < 0 || next >= photos.length) return;
    setMessage(null);
    onMove(next);
  }

  function download() {
    if (!photo || !mayStart()) return;
    setMessage(null);
    startTransition(async () => {
      const result = await send(() => getDownload(photo.id));
      if (!result.ok) {
        return startTransition(() =>
          setMessage(
            result.error.code === "SERVER_ERROR"
              ? "The download didn’t start. Check your connection and try again."
              : result.error.message,
          ),
        );
      }
      const link = document.createElement("a");
      link.href = result.data;
      link.rel = "noreferrer";
      link.click(); // the link tells the browser to save it, so the page stays
    });
  }

  const arrow = (step: number, icon: IconName, label: string, isEnd: boolean) => (
    <button
      type="button"
      aria-label={label}
      disabled={isEnd}
      onClick={() => move(step)}
      className={roundClass}
    >
      <Icon name={icon} />
    </button>
  );
  const previous = arrow(-1, "previous", "Previous photo", index === 0);
  const next = arrow(1, "next", "Next photo", index >= photos.length - 1);

  return (
    <dialog
      ref={dialog}
      aria-label={`Photos from ${title}`}
      onClose={onClose}
      onKeyDown={({ key }) => {
        if (key === "ArrowLeft") move(-1);
        if (key === "ArrowRight") move(1);
      }}
      className="bg-heading text-card fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none"
    >
      {photo && (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-4 p-4 md:px-6">
            <button
              type="button"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
              className={roundClass}
            >
              <Icon name="close" />
            </button>
            <p className="min-w-0 truncate max-md:sr-only">{title}</p>
            <button
              type="button"
              onClick={download}
              disabled={pending}
              className="border-card/25 bg-card/10 hover:bg-card/25 focus-visible:outline-card flex items-center gap-2 rounded-lg border px-4 py-3 text-[15px] leading-5 font-semibold transition-colors focus-visible:outline-2 disabled:opacity-70"
            >
              <Icon name="download" className="size-4.5" />
              Download
            </button>
          </div>

          <div className="flex min-h-0 grow items-center gap-4 px-3 md:px-6">
            <div className="max-md:hidden">{previous}</div>
            <div
              onTouchStart={({ touches }) =>
                (touchedAt.current = touches.length === 1 ? touches[0]!.clientX : null)
              }
              onTouchEnd={({ changedTouches }) => {
                if (touchedAt.current === null) return;
                const distance = changedTouches[0]!.clientX - touchedAt.current;
                if (Math.abs(distance) > 50) move(distance < 0 ? 1 : -1);
              }}
              className="flex h-full min-w-0 grow items-center justify-center"
            >
              <Image
                key={photo.id}
                src={photo.url}
                alt={`Photo ${index + 1} of ${total} from ${title}`}
                width={photo.width}
                height={photo.height}
                unoptimized
                loading="eager"
                onError={onBroken}
                // The small one is already here, so it fills the wait.
                style={{ backgroundImage: `url("${photo.thumbnailUrl}")` }}
                className="h-auto max-h-full w-auto max-w-full rounded-lg bg-cover object-contain"
              />
            </div>
            <div className="max-md:hidden">{next}</div>
          </div>

          {children && (
            <div className="flex justify-center gap-3 px-4 pt-4 *:max-md:grow">
              {children}
            </div>
          )}
          <div className="flex items-center justify-between gap-4 p-4 md:justify-center md:p-6">
            <div className="md:hidden">{previous}</div>
            <p role="status" className="text-center text-sm leading-5">
              {problem ??
                message ??
                `${(index + 1).toLocaleString("en-IN")} of ${total.toLocaleString("en-IN")}`}
            </p>
            <div className="md:hidden">{next}</div>
          </div>
        </div>
      )}
    </dialog>
  );
}
