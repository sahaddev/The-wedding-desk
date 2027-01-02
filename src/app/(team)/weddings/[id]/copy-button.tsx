"use client";

import { useEffect, useRef, useState } from "react";
import { type ButtonLook, buttonClass } from "./button-class";
import { Icon } from "./icons";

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
