import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink, cardClass } from "@/app/_home/ui";
import { formatDayWithWeekday, formatTimes, todayIn } from "@/lib/dates";
import { type TimeZone, zoneLetters } from "@/lib/time-zones";
import { requireUser } from "@/modules/auth/current-user";
import type { WeddingEvent } from "@/modules/events/types";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { CheckNotices } from "../../check-notices";
import { Icon, type IconName } from "../../icons";
import {
  loadDashboard,
  loadEvent,
  loadEventReplies,
  loadEvents,
} from "../../load-wedding";
import { TeamShell } from "../../team-shell";
import { DeleteEvent } from "./delete-event";
import { Timeline } from "./timeline";

export const metadata: Metadata = {
  title: "Event | The Wedding Desk",
  robots: { index: false },
};

export default async function EventPage({
  params,
  searchParams,
}: PageProps<"/weddings/[id]/events/[eventId]">) {
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const [weddings, event, invited, { check }] = await Promise.all([
    getMyWeddings(user.id),
    loadEvent(params),
    loadEventReplies(params),
    searchParams,
  ]);
  const events = check ? await loadEvents(params) : [];
  const { id: weddingId, timeZone } = dashboard.wedding;
  const eventsPage = `/weddings/${weddingId}/events`;
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      section="events"
      isInner
    >
      <main className="mx-auto max-w-280 px-4 pt-3 pb-12 md:px-8 lg:py-10">
        <CheckNotices check={check} wedding={dashboard.wedding} events={events} />
        <Link
          href={eventsPage}
          prefetch={false}
          className="text-muted hover:text-heading -ml-1 inline-flex items-center gap-1.5 px-1 py-2 text-[15px] font-medium"
        >
          <Icon name="back" className="size-4.5" />
          All events
        </Link>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h1 className="text-heading min-w-0 font-serif text-[32px] leading-10 text-balance wrap-anywhere lg:text-[44px] lg:leading-[52px]">
            {event.name}
          </h1>
          <div className="flex shrink-0 items-center gap-2">
            <ButtonLink href={`/weddings/${weddingId}/photos/${event.id}`} look="outline">
              Photos
            </ButtonLink>
            <ButtonLink href={`${eventsPage}/${event.id}/edit`} look="outline">
              Edit
            </ButtonLink>
            <DeleteEvent
              weddingId={weddingId}
              eventId={event.id}
              name={event.name}
              isWedding={event.type === "wedding"}
              invited={invited}
            />
          </div>
        </div>
        <div className="mt-6 grid items-start gap-6 lg:mt-8 xl:grid-cols-[2fr_3fr]">
          <Details event={event} timeZone={timeZone} />
          <Timeline weddingId={weddingId} event={event} />
        </div>
      </main>
    </TeamShell>
  );
}

function Details({ event, timeZone }: { event: WeddingEvent; timeZone: TimeZone }) {
  const { day, startTime, endTime, venue, mapUrl, notes } = event;
  const zone = zoneLetters(timeZone, day ?? todayIn(timeZone));
  return (
    <section className={`${cardClass} p-5 md:p-8`}>
      <h2 className="text-heading font-serif text-2xl leading-8">Event details</h2>
      <dl className="divide-line/60 mt-2 divide-y">
        <Row icon="events" label="Date" missing="Date to be decided">
          {day && formatDayWithWeekday(day)}
        </Row>
        <Row icon="clock" label="Time" missing="Time to be decided">
          {formatTimes(startTime, endTime, zone)}
        </Row>
        <Row icon="place" label="Venue" missing="Venue to be decided">
          {(venue || mapUrl) && (
            <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              {venue && <span className="min-w-0 wrap-anywhere">{venue}</span>}
              {mapUrl && (
                <a
                  href={mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-main hover:text-heading decoration-gold inline-flex items-center gap-1.5 py-1 text-[15px] font-medium underline underline-offset-4"
                >
                  Open map
                  <Icon name="open" className="size-4.5" />
                </a>
              )}
            </span>
          )}
        </Row>
        {notes && (
          <Row icon="notes" label="Notes (team only)">
            <span className="text-muted text-[15px] leading-6 wrap-anywhere whitespace-pre-line">
              {notes}
            </span>
          </Row>
        )}
      </dl>
    </section>
  );
}

function Row({
  icon,
  label,
  missing,
  children,
}: {
  icon: IconName;
  label: string;
  missing?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-3.5 py-4 last:pb-0">
      <Icon name={icon} className="text-bronze row-span-2 mt-0.5 size-5" />
      <dt className="text-muted text-sm">{label}</dt>
      <dd
        className={`col-start-2 mt-0.5 min-w-0 ${children ? "text-body" : "text-placeholder"}`}
      >
        {children || missing}
      </dd>
    </div>
  );
}
