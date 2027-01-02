"use client";

import Link from "next/link";
import { type ReactNode, type Ref, useEffect, useRef } from "react";
import { Icon } from "./icons";

/**
 * A panel at the side of a list. On phones it fills the screen. Escape, the backdrop and
 * the X all go through the X's link, so an `UnsavedGuard` can stop that one click.
 */
export function SidePanel({
  ref,
  title,
  page,
  onClose,
  children,
}: {
  ref?: Ref<HTMLDivElement>;
  title: string;
  /** Where the X leads when it is opened in a new tab. */
  page: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const closeLink = useRef<HTMLAnchorElement>(null);
  const pressed = useRef<EventTarget>(null);

  useEffect(() => {
    if (!panel.current?.open) panel.current?.showModal();
  }, []);

  return (
    <dialog
      ref={panel}
      aria-labelledby="panel-title"
      // A question inside the panel tells the panel too when it closes, so look at which.
      onCancel={(event) => {
        if (event.target !== panel.current) return;
        event.preventDefault();
        closeLink.current?.click();
      }}
      // Browsers can close it without a chance to stop them, such as on a second Escape.
      onClose={({ target }) => {
        if (target !== panel.current) return;
        panel.current?.showModal();
        closeLink.current?.click();
      }}
      onPointerDown={({ target }) => (pressed.current = target)}
      onClick={({ target }) => {
        const isBackdrop = target === panel.current && pressed.current === target;
        if (isBackdrop) closeLink.current?.click();
      }}
      className="bg-page md:bg-card md:border-line backdrop:bg-body/35 m-0 ml-auto h-dvh max-h-none w-full max-w-none transition-transform duration-200 ease-out motion-reduce:transition-none md:w-120 md:border-l md:starting:translate-x-full"
    >
      <div ref={ref} className="flex h-full flex-col">
        <div className="md:border-line/60 flex items-center justify-between gap-4 py-3 pr-2 pl-4 md:border-b md:py-5 md:pr-6 md:pl-8 short:py-3">
          <h2
            id="panel-title"
            className="text-heading min-w-0 font-serif text-[28px] leading-9 wrap-anywhere md:text-[32px] md:leading-10"
          >
            {title}
          </h2>
          <Link
            ref={closeLink}
            href={page}
            prefetch={false}
            aria-label="Close"
            onClick={(event) => {
              event.preventDefault();
              onClose();
            }}
            className="text-muted hover:text-heading hover:bg-chip flex size-12 shrink-0 items-center justify-center rounded-lg transition-colors"
          >
            <Icon name="close" className="size-6" />
          </Link>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export const panelBodyClass =
  "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 md:px-8 md:py-6 short:py-4";

export const panelFooterClass =
  "md:border-line/60 flex gap-3 px-4 pt-2 pb-4 md:border-t md:px-8 md:py-5 short:py-3";
