"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { ErrorBanner } from "@/app/(auth)/form-parts";
import { useOneAtATime } from "@/app/one-at-a-time";
import { makeQr } from "@/lib/qr";
import type { ActionError } from "@/lib/result";
import { QuestionDialog } from "../../question-dialog";
import { send } from "../../send";
import { buttonClass } from "../button-class";
import { CopyButton } from "../copy-button";
import { Icon } from "../icons";
import { replaceEventQrAction } from "./actions";
import { downloadCard } from "./print-card";

type Props = {
  weddingId: string;
  eventId: string;
  eventName: string;
  /** Like "Tanya & Vikram". */
  couple: string;
  /** What the code opens. */
  link: string;
};

/** The "QR code" button, and the panel with the code itself. */
export function QrButton({ className, ...props }: Props & { className: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Drawn only once it is asked for, because the Photos page has one for every event.
  const [wasOpened, setWasOpened] = useState(false);
  const { eventName } = props;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`QR code for ${eventName}`}
        onClick={() => {
          setWasOpened(true);
          dialog.current?.showModal();
        }}
        className={className}
      >
        <Icon name="qrCode" className="size-4.5" />
        QR code
      </button>
      <dialog
        ref={dialog}
        aria-label={`QR code for ${eventName}`}
        className="bg-card shadow-soft backdrop:bg-body/40 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-190 overflow-y-auto rounded-xl p-5 text-left md:p-8"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-heading min-w-0 font-serif text-2xl leading-8 wrap-anywhere md:text-[28px] md:leading-9">
            QR code for {eventName}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
            className="text-muted hover:text-heading hover:bg-chip -mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors"
          >
            <Icon name="close" />
          </button>
        </div>
        <p className="text-muted mt-1">
          Guests scan this to add their photos. No login needed.
        </p>
        {wasOpened && <Panel {...props} />}
      </dialog>
    </>
  );
}

function Panel({ weddingId, eventId, eventName, couple, link }: Props) {
  const question = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const [cantDraw, setCantDraw] = useState(false);
  const [wasReplaced, setWasReplaced] = useState(false);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);

  function replace() {
    if (!mayStart()) return;
    setError(null);
    startTransition(async () => {
      const result = await send(() => replaceEventQrAction(weddingId, eventId, { link }));
      if (result.ok) question.current?.close();
      startTransition(() => {
        if (result.ok) setWasReplaced(true);
        else setError(result.error);
      });
    });
  }

  return (
    <div className="mt-6 grid gap-8 md:grid-cols-2 md:items-center">
      <div className="mx-auto w-full max-w-72">
        <div className="border-line rounded-xl border p-3">
          <QrCode text={link} label={`QR code for ${eventName}`} />
        </div>
        <div className="mt-4 grid gap-2.5">
          {cantDraw && (
            <div className="*:mb-0">
              <ErrorBanner>We couldn’t make the card. Please try again.</ErrorBanner>
            </div>
          )}
          <button
            type="button"
            onClick={async () => {
              setCantDraw(false);
              await downloadCard({ couple, eventName, link }).catch(() =>
                setCantDraw(true),
              );
            }}
            className={buttonClass("primary")}
          >
            <Icon name="download" className="size-4.5" />
            Download for printing
          </button>
          <CopyButton
            text={link}
            label={`Copy the upload link for ${eventName}`}
            look="row"
          />
          <button
            type="button"
            onClick={() => {
              setError(null);
              question.current?.showModal();
            }}
            className={buttonClass("row")}
          >
            <Icon name="again" className="size-4.5" />
            Replace QR code
          </button>
        </div>
        <p role="status" className="text-main mt-3 text-center text-sm leading-5">
          {wasReplaced && "This is the new code. Print it again."}
        </p>
      </div>

      <div className="max-md:hidden">
        <div
          aria-hidden
          className="border-line bg-page mx-auto aspect-[148/210] w-64 rounded-lg border p-3.5"
        >
          <div className="border-gold bg-card flex h-full flex-col items-center rounded-t-full border px-4 pt-14 text-center">
            <p className="text-heading line-clamp-2 font-serif text-xl leading-6 text-balance wrap-anywhere">
              {couple}
            </p>
            <p className="text-bronze mt-1 line-clamp-1 font-semibold wrap-anywhere">
              {eventName}
            </p>
            <p className="text-muted mt-1.5 text-xs">Share your photos with us</p>
            <div className="mt-3 w-26">
              <QrCode text={link} label="" />
            </div>
            <p className="text-body mt-auto mb-3 flex items-center gap-1.5 text-[11px]">
              <Icon name="camera" className="text-bronze size-3.5" />
              Scan with your phone camera
            </p>
          </div>
        </div>
        <p className="text-muted mt-3 text-center text-sm">The A5 card for printing</p>
      </div>

      <QuestionDialog
        ref={question}
        title="Replace this QR code?"
        stay="Cancel"
        goOn={pending ? "Replacing…" : "Replace QR code"}
        onGoOn={replace}
        pending={pending}
        error={error}
      >
        Any printed copies will stop working, and so will the link you shared.
      </QuestionDialog>
    </div>
  );
}

function QrCode({ text, label }: { text: string; label: string }) {
  const { size, path } = useMemo(() => {
    const rows = makeQr(text);
    const squares = rows.flatMap((row, y) =>
      row.flatMap((isDark, x) => (isDark ? `M${x + 4} ${y + 4}h1v1h-1z` : [])),
    );
    return { size: rows.length + 8, path: squares.join("") };
  }, [text]);
  return (
    <svg
      role={label ? "img" : undefined}
      aria-label={label || undefined}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="block w-full"
    >
      <path d={path} className="fill-heading" />
    </svg>
  );
}
