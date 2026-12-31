"use client";

import Link from "next/link";
import { type ComponentProps, useEffect, useRef, useState } from "react";
import { whatsAppLink } from "@/lib/whatsapp";
import type { Invitation } from "@/modules/invitations/types";
import { Icon } from "../icons";

const looks = {
  primary: "bg-main text-card hover:bg-heading py-3.5",
  outline:
    "border-main/40 text-heading hover:border-heading hover:bg-section border py-3.5",
  row: "border-main/40 text-heading hover:border-heading hover:bg-section border py-2.5",
};

const buttonClass = (look: keyof typeof looks) =>
  `focus-visible:outline-main relative z-1 flex items-center justify-center gap-2 rounded-lg px-4 text-[15px] leading-5 font-semibold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 ${looks[look]}`;

type Props = {
  family: Pick<Invitation, "familyName" | "phone" | "link">;
  look: keyof typeof looks;
};

export function CopyLink({ family: { familyName, link }, look }: Props) {
  const [outcome, setOutcome] = useState<"copied" | "failed" | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!outcome) return;
    const timer = setTimeout(() => setOutcome(null), 2500);
    return () => clearTimeout(timer);
  }, [outcome]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setOutcome("copied");
    } catch {
      setOutcome(copyTheOldWay(link, button.current) ? "copied" : "failed");
    }
  }

  return (
    <button
      ref={button}
      type="button"
      onClick={copy}
      aria-label={`Copy link for ${familyName}`}
      className={buttonClass(look)}
    >
      <Icon name={outcome === "copied" ? "check" : "copy"} className="size-4.5" />
      <span aria-live="polite">
        {outcome === "copied"
          ? "Copied"
          : outcome === "failed"
            ? "Couldn’t copy"
            : "Copy link"}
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

/** Opens WhatsApp with the message. The person still presses Send there. */
export function ShareOnWhatsApp({
  family: { familyName, phone, link },
  look,
  couple,
  canReply,
}: Props & {
  couple: string;
  /** Not when every event they are invited to has started. */
  canReply: boolean;
}) {
  const request = canReply
    ? `With joy, we invite you to the wedding of ${couple}. Please open your invitation and tell us if you can come:`
    : `Here is your invitation to the wedding of ${couple}:`;
  const message = `Dear ${familyName},\n\n${request}\n${link}`;
  return (
    <a
      href={whatsAppLink(phone, message)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Share on WhatsApp with ${familyName}`}
      className={buttonClass(look)}
    >
      <Icon name="chat" className="size-4.5" />
      {look === "row" ? "WhatsApp" : "Share on WhatsApp"}
    </a>
  );
}

/** Instead of sharing, for a family without an event: their page would be empty. */
export function ChooseEvents({
  familyName,
  look,
  editLink,
}: {
  familyName: string;
  look: keyof typeof looks;
  editLink: ComponentProps<typeof Link>;
}) {
  return (
    <Link
      {...editLink}
      aria-label={`Choose events for ${familyName}`}
      className={buttonClass(look)}
    >
      <Icon name="events" className="size-4.5" />
      Choose events
    </Link>
  );
}

export function LinkBox({ link }: { link: string }) {
  return (
    <p className="bg-section border-line text-body mt-2 flex items-start gap-2.5 rounded-lg border px-4 py-3 text-[15px] leading-6">
      <Icon name="lock" className="text-bronze mt-0.5 size-4.5" />
      <span className="min-w-0 select-all wrap-anywhere">{link}</span>
    </p>
  );
}
