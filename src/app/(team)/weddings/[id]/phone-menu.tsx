"use client";

import { type MouseEvent, type ReactNode, useEffect, useRef } from "react";
import { Icon } from "./icons";

const buttonClass =
  "text-heading hover:bg-chip flex size-12 items-center justify-center rounded-lg transition-colors";

/** The side menu on phones and tablets, opened with a button. */
export function PhoneMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDialogElement>(null);

  // Turning a tablet can bring the fixed menu back. An open one would then block the page.
  useEffect(() => {
    const wide = window.matchMedia("(width >= 64rem)");
    const close = () => menu.current?.close();
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  function closeAfterClick({ target }: MouseEvent<HTMLDialogElement>) {
    const isBackdrop = target === menu.current;
    if (isBackdrop || (target as Element).closest("a")) menu.current?.close();
  }

  return (
    <>
      <button
        type="button"
        aria-label="Open menu"
        aria-haspopup="dialog"
        onClick={() => menu.current?.showModal()}
        className={`-mr-3 ${buttonClass}`}
      >
        <Icon name="menu" className="size-6" />
      </button>
      <dialog
        ref={menu}
        aria-label="Menu"
        onClick={closeAfterClick}
        className="bg-section backdrop:bg-body/30 m-0 h-dvh max-h-none w-72 max-w-[85vw]"
      >
        <div className="relative h-full">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => menu.current?.close()}
            className={`absolute top-3 right-2 ${buttonClass}`}
          >
            <Icon name="close" className="size-6" />
          </button>
          {children}
        </div>
      </dialog>
    </>
  );
}
