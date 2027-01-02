"use client";

import Link from "next/link";
import { type ComponentProps, useDeferredValue, useState } from "react";
import { SaveErrorBanner } from "@/app/(auth)/form-parts";
import { Arch, cardClass } from "@/app/_home/ui";
import { nameKey } from "@/lib/name-key";
import { phoneMatches } from "@/lib/phone";
import {
  canReply,
  countReplies,
  describeReplies,
  matchReplies,
  type ReplySummary,
  spellEmailStatus,
  summarize,
} from "@/modules/invitations/summary";
import type { EmailStatus, Invitation, InvitedEvent } from "@/modules/invitations/types";
import { addButtonClass, EmptyList, textButtonClass } from "../empty-list";
import { Icon } from "../icons";
import { useRecordPanel } from "../use-record-panel";
import { FamilyForm } from "./family-form";
import { AddedPanel, FamilyDetails } from "./family-panels";
import { type Limited, LimitNotice, SendEmails } from "./send-emails";
import { ChooseEvents, CopyLink, ShareOnWhatsApp } from "./share-link";

const PAGE_SIZE = 50;

const EMAIL_FILTERS = {
  "": "All",
  not_sent: "Not emailed yet",
  failed: "Couldn’t send",
  unsure: "Not sure it was sent",
  no_address: "No email address",
} satisfies Partial<Record<EmailStatus["state"] | "", string>>;

type EmailFilter = keyof typeof EMAIL_FILTERS;

type Props = {
  weddingId: string;
  /** Like `Ananya & Kabir`. */
  couple: string;
  invitations: Invitation[];
  events: InvitedEvent[];
};

/** Every invited family, with the panels that add, show and edit one. */
export function InvitationBoard({ weddingId, couple, invitations, events }: Props) {
  const [search, setSearch] = useState("");
  const [eventId, setEventId] = useState("");
  const [emailFilter, setEmailFilter] = useState<EmailFilter>("");
  const [limited, setLimited] = useState<Limited | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [news, setNews] = useState("");
  const [added, setAdded] = useState<Invitation | null>(null);
  const [formCount, setFormCount] = useState(0);
  const page = `/weddings/${weddingId}/invitations`;
  const details = useRecordPanel(page, "family", invitations);
  const editing = useRecordPanel(page, "edit", invitations);

  // Panels keep the family they opened with, but links and replies must be the latest.
  const latest = (family: Invitation) =>
    invitations.find(({ id }) => id === family.id) ?? family;

  // The chosen event can be deleted by someone else. Everyone shows again then.
  const chosenEvent = events.some(({ id }) => id === eventId) ? eventId : "";
  const wanted = useDeferredValue(search);
  const matching = invitations.filter(
    (family) =>
      (!chosenEvent || family.eventIds.includes(chosenEvent)) &&
      (!emailFilter || family.emailStatus.state === emailFilter) &&
      matches(family, wanted),
  );
  const shown = matching.slice(0, limit);
  const isEmpty = invitations.length === 0;

  function clearFilters() {
    setSearch("");
    setEventId("");
    setEmailFilter("");
    setLimit(PAGE_SIZE);
  }

  function filterByEmail(state: EmailFilter) {
    setEmailFilter(state);
    setLimit(PAGE_SIZE);
  }

  // Not the ones whose every event has started. Their details can still send it.
  const unsent = invitations.filter(
    (family) =>
      ["not_sent", "failed", "unsure"].includes(family.emailStatus.state) &&
      family.emailStatus.isRetrySafe &&
      canReply(family, events),
  );
  const withEmail = invitations.filter(({ email }) => email);
  // Few families are ever in this state, so the choice shows only when it finds some.
  const filters = (Object.keys(EMAIL_FILTERS) as EmailFilter[]).filter(
    (state) =>
      state !== "unsure" ||
      emailFilter === state ||
      withEmail.some(({ emailStatus }) => emailStatus.state === state),
  );

  const addButton =
    events.length > 0 ? (
      <Link
        {...details.linkTo("new")}
        onClickCapture={() => setAdded(null)}
        className={unsent.length > 0 ? secondButtonClass : addButtonClass}
      >
        <Icon name="add" className="size-4.5" />
        Add family
      </Link>
    ) : (
      <Link
        href={`/weddings/${weddingId}/events/new`}
        prefetch={false}
        className={addButtonClass}
      >
        <Icon name="add" className="size-4.5" />
        Add event
      </Link>
    );

  return (
    <>
      <div className="flex items-start justify-between gap-5 max-md:flex-col">
        <div>
          <h1 className="text-heading font-serif text-[32px] leading-10 lg:text-[44px] lg:leading-[52px]">
            Invitations
          </h1>
          {!isEmpty && (
            <p className="text-muted mt-1">{describeReplies(invitations, events)}</p>
          )}
        </div>
        {!isEmpty && (
          <SendEmails
            weddingId={weddingId}
            families={unsent}
            hasEmails={withEmail.length > 0}
            isAllSent={withEmail.every(({ emailStatus }) => emailStatus.state === "sent")}
            onLimit={setLimited}
            onNews={setNews}
          >
            {addButton}
          </SendEmails>
        )}
      </div>
      <p role="status" className="sr-only">
        {news}
      </p>

      {limited && <LimitNotice {...limited} onClose={() => setLimited(null)} />}

      {(details.isMissing || editing.isMissing) && (
        <div className="mt-5 -mb-2">
          <SaveErrorBanner
            error={{
              code: "NOT_FOUND",
              message: "We couldn’t find that family. It may have been deleted.",
            }}
          />
        </div>
      )}

      {isEmpty ? (
        <EmptyList
          icon="invitations"
          title="No families invited yet"
          text={
            events.length > 0
              ? "Add a family to create their private link."
              : "Add an event first, so you can invite families to it."
          }
        >
          {addButton}
        </EmptyList>
      ) : (
        <>
          {events.length > 0 && <EventCards events={events} invitations={invitations} />}

          <div className="mt-6 flex gap-3 max-md:flex-col lg:mt-8">
            <div className="relative flex-1">
              <Icon
                name="search"
                className="text-placeholder pointer-events-none absolute inset-y-0 left-3.5 my-auto size-5"
              />
              <input
                type="search"
                aria-label="Search families"
                placeholder="Search by family name or phone"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setLimit(PAGE_SIZE);
                }}
                className="bg-card border-line text-body placeholder:text-placeholder focus:border-main focus:ring-main/20 h-12 w-full rounded-lg border pr-4 pl-11 transition-colors focus:ring-2 focus:outline-none"
              />
            </div>
            {events.length > 1 && (
              <div className="relative">
                <select
                  aria-label="Show families invited to"
                  value={chosenEvent}
                  onChange={(event) => {
                    setEventId(event.target.value);
                    setLimit(PAGE_SIZE);
                  }}
                  className="bg-card border-line text-body hover:border-heading focus-visible:outline-main h-12 w-full appearance-none truncate rounded-lg border pr-9 pl-3.5 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 md:w-52"
                >
                  <option value="">All events</option>
                  {events.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
                <Icon
                  name="down"
                  className="text-muted pointer-events-none absolute inset-y-0 right-3 my-auto size-4"
                />
              </div>
            )}
            <div className="relative md:hidden">
              <select
                aria-label="Show families by email"
                value={emailFilter}
                onChange={(event) => filterByEmail(event.target.value as EmailFilter)}
                className="bg-card border-line text-body hover:border-heading focus-visible:outline-main h-12 w-full appearance-none truncate rounded-lg border pr-9 pl-3.5 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {filters.map((state) => (
                  <option key={state} value={state}>
                    {state ? EMAIL_FILTERS[state] : "All emails"}
                  </option>
                ))}
              </select>
              <Icon
                name="down"
                className="text-muted pointer-events-none absolute inset-y-0 right-3 my-auto size-4"
              />
            </div>
          </div>
          <div
            role="group"
            aria-label="Show families by email"
            className="mt-4 flex flex-wrap gap-2 max-md:hidden"
          >
            {filters.map((state) => {
              const isChosen = state === emailFilter;
              return (
                <button
                  key={state}
                  type="button"
                  aria-pressed={isChosen}
                  onClick={() => filterByEmail(state)}
                  className={`focus-visible:outline-main h-11 shrink-0 rounded-full border px-4 text-[15px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-3 ${isChosen ? "bg-main border-main text-card focus-visible:outline-card" : "bg-card border-line text-muted hover:border-main/50"}`}
                >
                  {EMAIL_FILTERS[state]}
                </button>
              );
            })}
          </div>

          {matching.length > 0 ? (
            <ul className="md:bg-card md:border-line md:shadow-soft md:divide-line/60 mt-4 max-md:space-y-4 md:divide-y md:rounded-xl md:border">
              {shown.map((family) => (
                <FamilyRow
                  key={family.id}
                  family={family}
                  events={events}
                  couple={couple}
                  link={details.linkTo(family.id)}
                  editLink={editing.linkTo(family.id)}
                />
              ))}
            </ul>
          ) : (
            <section
              className={`${cardClass} mt-4 flex flex-col items-center px-6 py-10 text-center`}
            >
              <h2 className="text-heading font-serif text-2xl leading-8">
                No families match
              </h2>
              <p className="text-muted mt-1.5">
                Try another name, event or email filter.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className={`${textButtonClass} mt-3`}
              >
                Clear filters
              </button>
            </section>
          )}
          {matching.length > shown.length && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setLimit(limit + PAGE_SIZE)}
                className={textButtonClass}
              >
                Show more ({matching.length - shown.length} left)
              </button>
            </div>
          )}
          <div className="bg-page sticky bottom-0 z-5 mt-6 py-3 md:hidden">
            {addButton}
          </div>
        </>
      )}

      {details.asked === "new" &&
        (added ? (
          <AddedPanel
            family={latest(added)}
            events={events}
            couple={couple}
            page={page}
            onClose={details.close}
            onAddAnother={() => {
              setAdded(null);
              setFormCount(formCount + 1);
            }}
          />
        ) : (
          <FamilyForm
            key={formCount}
            weddingId={weddingId}
            events={events}
            page={page}
            onClose={details.close}
            onDone={(message, family) => {
              setNews(message);
              setAdded(family);
              // A new family must not be hidden by a filter chosen earlier.
              clearFilters();
            }}
          />
        ))}
      {details.record && (
        <FamilyDetails
          key={details.asked}
          weddingId={weddingId}
          family={latest(details.record)}
          events={events}
          couple={couple}
          page={page}
          editLink={editing.linkTo(
            details.record.id,
            details.linkTo(details.record.id).href,
          )}
          onClose={details.close}
          onDeleted={() => {
            setNews("Family deleted");
            details.finish();
          }}
          onNews={setNews}
        />
      )}
      {editing.record && (
        <FamilyForm
          key={`edit-${editing.asked}`}
          weddingId={weddingId}
          saved={latest(editing.record)}
          events={events}
          page={page}
          onClose={editing.close}
          onDone={(message) => {
            setNews(message);
            editing.finish();
          }}
        />
      )}
    </>
  );
}

function matches({ familyName, phone }: Invitation, wanted: string): boolean {
  const typed = nameKey(wanted);
  if (!typed) return true;
  if (nameKey(familyName).includes(typed)) return true;
  return /^[\d\s()+.-]+$/.test(typed) && phoneMatches(phone, typed);
}

function EventCards({
  events,
  invitations,
}: {
  events: InvitedEvent[];
  invitations: Invitation[];
}) {
  return (
    <ul
      aria-label="Replies by event"
      className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:mt-8 xl:grid-cols-4"
    >
      {events.map(({ id, name, isClosed }) => {
        const { invited, people, missing } = countReplies(id, invitations);
        const isWaiting = missing > 0 && !isClosed;
        return (
          <li
            key={id}
            className={`${cardClass} relative flex flex-col overflow-hidden p-4 md:p-5`}
          >
            <Arch className="border-gold/60 absolute -right-2 -bottom-3 h-16 w-12 border max-md:hidden" />
            <h2 className="text-heading font-serif text-xl leading-7 wrap-anywhere">
              {name}
            </h2>
            <p className="text-body mt-1 text-[15px] leading-6">
              {people === 1 ? "1 person" : `${people} people`} coming
            </p>
            <p
              className={`relative mt-auto pt-1.5 text-sm leading-5 ${isWaiting ? "text-bronze" : missing > 0 || invited === 0 ? "text-muted" : "text-main"}`}
            >
              {invited === 0
                ? "No one invited yet"
                : missing === 0
                  ? "Everyone replied"
                  : `${missing} ${missing === 1 ? "family" : "families"} ${isClosed ? "didn’t reply" : "to reply"}`}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

const DOTS = { replied: "bg-main", waiting: "bg-gold", none: "bg-line" };
const TEXTS = { replied: "text-main", waiting: "text-bronze", none: "text-muted" };
const PILLS = {
  replied: "bg-mint-light/70 text-heading",
  waiting: "bg-gold-light/70 text-bronze",
  none: "bg-chip text-muted",
};

const EMAIL_TEXTS: Record<EmailStatus["state"], string> = {
  sent: "text-main",
  failed: "text-bronze",
  unsure: "text-bronze",
  sending: "text-muted",
  not_sent: "text-muted",
  no_address: "text-muted",
};

const secondButtonClass =
  "border-main/40 text-heading hover:border-heading hover:bg-section bg-card flex items-center justify-center gap-2 rounded-xl border px-7 py-[13px] text-[15px] leading-5 font-semibold transition-colors";

function FamilyRow({
  family,
  events,
  couple,
  link,
  editLink,
}: {
  family: Invitation;
  events: InvitedEvent[];
  couple: string;
  link: ComponentProps<typeof Link>;
  editLink: ComponentProps<typeof Link>;
}) {
  const summary: ReplySummary = summarize(family, events);
  return (
    <li className="max-md:bg-card max-md:border-line max-md:shadow-soft hover:bg-section/60 relative px-5 py-5 transition-colors max-md:rounded-xl max-md:border md:flex md:flex-wrap md:items-center md:gap-x-5 md:gap-y-3 md:px-6 md:first:rounded-t-xl md:last:rounded-b-xl">
      <div className="flex items-start justify-between gap-3 md:w-44 lg:w-48">
        <div className="min-w-0">
          <h2 className="text-heading text-lg leading-6 font-semibold wrap-anywhere md:text-base">
            <Link
              {...link}
              className="focus-visible:after:outline-main outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:-outline-offset-2"
            >
              {family.familyName}
            </Link>
          </h2>
          <p className="text-muted mt-0.5 text-sm leading-5">{family.phone}</p>
        </div>
        <span
          className={`max-w-1/2 shrink-0 rounded-full px-3 py-1 text-sm leading-5 font-medium md:hidden ${PILLS[summary.state]}`}
        >
          {summary.text}
        </span>
      </div>
      <ul
        aria-label="Invited to"
        className="flex min-w-0 flex-wrap gap-1.5 max-md:mt-3 md:flex-1"
      >
        {matchReplies(family, events).map(({ event }) => (
          <li
            key={event.id}
            className="bg-section border-line text-muted max-w-full truncate rounded-full border px-2.5 text-sm leading-6"
          >
            {event.name}
          </li>
        ))}
      </ul>
      <p
        className={`hidden items-center gap-2 text-sm leading-5 max-md:mt-3 max-md:flex ${EMAIL_TEXTS[family.emailStatus.state]}`}
      >
        <Icon
          name={
            ["failed", "unsure"].includes(family.emailStatus.state)
              ? "info"
              : "invitations"
          }
          className="size-4.5"
        />
        {spellEmailStatus(family.emailStatus)}
      </p>
      <div className="w-44 shrink-0 max-md:hidden">
        <p
          className={`flex items-center gap-2 text-[15px] leading-5 font-medium ${TEXTS[summary.state]}`}
        >
          <span
            aria-hidden
            className={`size-2 shrink-0 rounded-full ${DOTS[summary.state]}`}
          />
          {summary.text}
        </p>
        <p
          className={`mt-1 pl-4 text-sm leading-5 ${EMAIL_TEXTS[family.emailStatus.state]}`}
        >
          {spellEmailStatus(family.emailStatus)}
        </p>
      </div>
      {family.eventIds.length > 0 ? (
        <div className="grid grid-cols-2 gap-2.5 max-md:mt-4 md:ml-auto">
          <CopyLink family={family} look="row" />
          <ShareOnWhatsApp
            family={family}
            look="row"
            couple={couple}
            canReply={canReply(family, events)}
          />
        </div>
      ) : (
        <div className="grid max-md:mt-4 md:ml-auto">
          <ChooseEvents familyName={family.familyName} look="row" editLink={editLink} />
        </div>
      )}
    </li>
  );
}
