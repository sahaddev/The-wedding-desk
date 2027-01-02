"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { whatsAppLink } from "@/lib/whatsapp";
import type { Invitation } from "@/modules/invitations/types";
import { type ButtonLook, buttonClass } from "../button-class";
import { CopyButton } from "../copy-button";
import { Icon } from "../icons";

type Props = {
  family: Pick<Invitation, "familyName" | "phone" | "link">;
  look: ButtonLook;
};

export const CopyLink = ({ family: { familyName, link }, look }: Props) => (
  <CopyButton text={link} label={`Copy link for ${familyName}`} look={look} />
);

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
  look: ButtonLook;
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
