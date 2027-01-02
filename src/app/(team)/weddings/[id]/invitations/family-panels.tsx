"use client";

import Link from "next/link";
import { type ComponentProps, useRef, useState, useTransition } from "react";
import { SaveErrorBanner } from "@/app/(auth)/form-parts";
import { useOneAtATime } from "@/app/one-at-a-time";
import { formatDay } from "@/lib/dates";
import { toDialled } from "@/lib/phone";
import type { ActionError } from "@/lib/result";
import { canReply, matchReplies } from "@/modules/invitations/summary";
import type { Invitation, InvitedEvent } from "@/modules/invitations/types";
import { QuestionDialog } from "../../question-dialog";
import { send } from "../../send";
import { Icon } from "../icons";
import { DeleteQuestion } from "../record-panel";
import { panelBodyClass, panelFooterClass, SidePanel } from "../side-panel";
import { useStillOpen } from "../use-still-open";
import { deleteInvitationAction, replaceInvitationLinkAction } from "./actions";
import { EmailCard } from "./email-card";
import { ChooseEvents, CopyLink, LinkBox, ShareOnWhatsApp } from "./share-link";

const people = (count: number) => (count === 1 ? "1 person" : `${count} people`);

/** What the panel shows right after a family is added. */
export function AddedPanel({
  family,
  events,
  couple,
  page,
  onClose,
  onAddAnother,
}: {
  family: Invitation;
  events: InvitedEvent[];
  couple: string;
  page: string;
  onClose: () => void;
  onAddAnother: () => void;
}) {
  const hasEvents = family.eventIds.length > 0;
  return (
    <SidePanel title="Add family" page={page} onClose={onClose}>
      <div className={`${panelBodyClass} flex flex-col`}>
        <div className="flex flex-col items-center py-4 text-center" role="status">
          <span className="bg-mint-light/70 text-heading flex size-16 items-center justify-center rounded-full">
            <Icon name="check" className="size-8" />
          </span>
          <h3 className="text-heading mt-5 font-serif text-2xl leading-8 text-balance wrap-anywhere">
            {family.familyName} is added
          </h3>
          <p className="text-muted mt-2 text-balance">
            {hasEvents
              ? "Their private invitation link is ready. Send it only to them, because anyone with the link can reply."
              : "Their event has just been deleted. Close this and open the family from the list to choose another, then share their link."}
          </p>
        </div>
        {hasEvents && (
          <>
            <LinkBox link={family.link} />
            <div className="mt-5 grid gap-3">
              <CopyLink family={family} look="primary" />
              <ShareOnWhatsApp
                family={family}
                look="outline"
                couple={couple}
                canReply={canReply(family, events)}
              />
            </div>
            {family.email && (
              <p className="text-muted mt-5 text-center text-sm leading-[22px] text-balance">
                Nothing has been emailed yet. To email the invitation, use “Send emails”
                on the Invitations page, or open this family from the list.
              </p>
            )}
          </>
        )}
        <button
          type="button"
          onClick={onAddAnother}
          className="text-main hover:text-heading decoration-gold mx-auto mt-6 px-2 py-2.5 text-[15px] font-semibold underline underline-offset-4"
        >
          Add another family
        </button>
      </div>
    </SidePanel>
  );
}

/** One family with its link and replies. */
export function FamilyDetails({
  weddingId,
  family,
  events,
  couple,
  page,
  editLink,
  onClose,
  onDeleted,
  onNews,
}: {
  weddingId: string;
  family: Invitation;
  events: InvitedEvent[];
  couple: string;
  page: string;
  editLink: ComponentProps<typeof Link>;
  onClose: () => void;
  onDeleted: () => void;
  /** For screen readers. */
  onNews: (message: string) => void;
}) {
  const [error, setError] = useState<ActionError | null>(null);
  const [isReplaced, setIsReplaced] = useState(false);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const isStillOpen = useStillOpen();
  const linkQuestion = useRef<HTMLDialogElement>(null);
  const deleteQuestion = useRef<HTMLDialogElement>(null);
  const { id, familyName, phone, link } = family;
  const hasEvents = family.eventIds.length > 0;

  function replaceLink() {
    if (!mayStart()) return;
    setError(null);
    setIsReplaced(false);
    startTransition(async () => {
      const result = await send(() =>
        replaceInvitationLinkAction(weddingId, id, { link }),
      );
      if (!isStillOpen()) return;
      startTransition(() => {
        linkQuestion.current?.close();
        setIsReplaced(result.ok);
        if (result.ok) onNews("New link made");
        else setError(result.error);
      });
    });
  }

  return (
    <>
      <SidePanel title={familyName} page={page} onClose={onClose}>
        <div className={panelBodyClass}>
          <a
            href={`tel:${toDialled(phone)}`}
            className="text-body hover:text-heading -mt-1 -ml-1 inline-flex min-h-11 items-center gap-2 px-1 hover:underline"
          >
            <Icon name="phone" className="text-bronze size-4.5" />
            {phone}
          </a>

          <section aria-labelledby="link-title" className="mt-4">
            <h3 id="link-title" className="text-body text-[15px] font-semibold">
              Private link
            </h3>
            {hasEvents ? (
              <LinkBox link={link} />
            ) : (
              <p className="text-muted mt-1.5">
                They aren&apos;t invited to any event now, so there is nothing for them to
                reply to. Choose an event first, then share their link.
              </p>
            )}
            <p
              role="status"
              className="text-bronze text-sm leading-[22px] not-empty:mt-2"
            >
              {isReplaced &&
                "This is the new link. The old one has stopped working, also in an email sent before, so share this one with the family."}
            </p>
            {error && (
              <div className="mt-4 -mb-2">
                <SaveErrorBanner error={error} />
              </div>
            )}
            {hasEvents ? (
              <>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <CopyLink family={family} look="primary" />
                  <ShareOnWhatsApp
                    family={family}
                    look="outline"
                    couple={couple}
                    canReply={canReply(family, events)}
                  />
                </div>
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-main hover:text-heading decoration-gold mt-2 inline-flex items-center gap-1.5 py-2.5 text-[15px] font-semibold underline underline-offset-4"
                >
                  See their page
                  <Icon name="open" className="size-4.5" />
                </a>
              </>
            ) : (
              <div className="mt-4 grid">
                <ChooseEvents
                  familyName={familyName}
                  look="primary"
                  editLink={editLink}
                />
              </div>
            )}
          </section>

          {hasEvents && (
            <EmailCard
              // The message about the last try is only about this address and link.
              key={`${family.email} ${link}`}
              weddingId={weddingId}
              family={family}
              editLink={editLink}
              onNews={onNews}
            />
          )}

          {hasEvents && (
            <section aria-labelledby="replies-title" className="mt-7">
              <h3
                id="replies-title"
                className="text-heading font-serif text-2xl leading-8"
              >
                Replies
              </h3>
              <ul className="divide-line/60 border-line/60 mt-2 divide-y border-y">
                {matchReplies(family, events).map(({ event, reply }) => (
                  <li key={event.id} className="flex justify-between gap-4 py-4">
                    <span className="text-body min-w-0 font-medium wrap-anywhere">
                      {event.name}
                    </span>
                    <span className="shrink-0 text-right">
                      <span
                        className={`block font-medium ${!reply ? (event.isClosed ? "text-muted" : "text-bronze") : reply.status === "coming" ? "text-main" : "text-muted"}`}
                      >
                        {!reply
                          ? event.isClosed
                            ? "Didn’t reply"
                            : "Waiting for reply"
                          : reply.status === "coming"
                            ? `Coming • ${people(reply.headcount)}`
                            : "Not coming"}
                      </span>
                      {reply && (
                        <span className="text-muted block text-sm">
                          Replied {formatDay(reply.repliedOn)}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {hasEvents && (
            <section aria-labelledby="reminders-title" className="mt-7">
              <h3
                id="reminders-title"
                className="text-heading font-serif text-2xl leading-8"
              >
                Reminders
              </h3>
              <ul className="divide-line/60 border-line/60 mt-2 divide-y border-y">
                {family.reminders.map(({ eventId, text }) => (
                  <li key={eventId} className="py-4">
                    <span className="text-body block font-medium wrap-anywhere">
                      {events.find(({ id }) => id === eventId)?.name}
                    </span>
                    <span className="text-muted block text-[15px] leading-6">{text}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className={`${panelFooterClass} flex-wrap items-center`}>
          <Link
            {...editLink}
            className="border-line text-heading hover:border-heading rounded-lg border px-6 py-3.5 text-[15px] leading-5 font-semibold transition-colors short:py-2.5"
          >
            Edit
          </Link>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => linkQuestion.current?.showModal()}
            className="border-line text-heading hover:border-heading rounded-lg border px-4 py-3.5 text-[15px] leading-5 font-semibold transition-colors short:py-2.5"
          >
            Make a new link
          </button>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => deleteQuestion.current?.showModal()}
            className="text-error-deep ml-auto rounded-lg px-2 py-3.5 text-[15px] leading-5 font-semibold hover:underline short:py-2.5"
          >
            Delete
          </button>
        </div>
      </SidePanel>
      <QuestionDialog
        ref={linkQuestion}
        title="Make a new link?"
        stay="Keep this one"
        goOn={pending ? "Making it…" : "Make new link"}
        onGoOn={replaceLink}
        pending={pending}
        isHarmless
      >
        The old link will stop working. You&apos;ll need to share the new one.
      </QuestionDialog>
      <DeleteQuestion
        ref={deleteQuestion}
        title="Delete this invitation?"
        summary={`${familyName}, ${phone}.`}
        after="Their link will stop working and their replies will be lost."
        remove={() => deleteInvitationAction(weddingId, id)}
        onDeleted={() => isStillOpen() && onDeleted()}
      />
    </>
  );
}
