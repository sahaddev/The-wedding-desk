"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";

const looks = {
  primary: "bg-main text-card hover:bg-heading py-3.5",
  outline:
    "border-main/40 text-heading hover:border-heading hover:bg-section border py-3.5",
  row: "border-main/40 text-heading hover:border-heading hover:bg-section border py-2.5",
};

export type ButtonLook = keyof typeof looks;

export const buttonClass = (look: ButtonLook) =>
  `focus-visible:outline-main relative z-1 flex items-center justify-center gap-2 rounded-lg px-4 text-[15px] leading-5 font-semibold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 ${looks[look]}`;

/** Copies a link, and says so on the button itself. */
export function CopyButton({
  text,
  label,
  look,
  children = "Copy link",
}: {
  text: string;
  /** Says which link it is, for screen readers. */
  label: string;
  look: ButtonLook;
  children?: string;
}) {
  const [outcome, setOutcome] = useState<"copied" | "failed" | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!outcome) return;
    const timer = setTimeout(() => setOutcome(null), 2500);
    return () => clearTimeout(timer);
  }, [outcome]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setOutcome("copied");
    } catch {
      setOutcome(copyTheOldWay(text, button.current) ? "copied" : "failed");
    }
  }

  return (
    <button
      ref={button}
      type="button"
      onClick={copy}
      aria-label={label}
      className={buttonClass(look)}
    >
      <Icon name={outcome === "copied" ? "check" : "copy"} className="size-4.5" />
      <span aria-live="polite">
        {outcome === "copied"
          ? "Copied"
          : outcome === "failed"
            ? "Couldn’t copy"
            : children}
      </span>
    </button>
  );
}

/** For browsers that refuse the newer way. An open panel only lets its own parts be used. */
function copyTheOldWay(text: string, button: HTMLElement | null): boolean {
  const place = button?.closest("dialog") ?? document.body;
  const field = document.createElement("textarea");
  field.value = text;
  field.className = "fixed opacity-0";
  place.append(field);
  field.select();
  const worked = document.execCommand("copy");
  field.remove();
  button?.focus();
  return worked;
}
