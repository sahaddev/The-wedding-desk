import type { Metadata } from "next";
import Link from "next/link";
import { Arch, ButtonLink, cardClass } from "@/app/_home/ui";
import { formatDayWithWeekday } from "@/lib/dates";
import { requireUser } from "@/modules/auth/current-user";
import { EVENT_NAMES, EVENT_TYPES, type WeddingEvent } from "@/modules/events/types";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { CheckNotices } from "../check-notices";
import { Icon } from "../icons";
import { loadDashboard, loadEvents } from "../load-wedding";
import { TeamShell } from "../team-shell";
import { TimeAndVenue } from "./event-line";

export const metadata: Metadata = {
  title: "Events | The Wedding Desk",
  robots: { index: false },
};

export default async function EventsPage({
  params,
  searchParams,
}: PageProps<"/weddings/[id]/events">) {
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const [weddings, events, { check }] = await Promise.all([
    getMyWeddings(user.id),
    loadEvents(params),
    searchParams,
  ]);
  const eventsPage = `/weddings/${dashboard.wedding.id}/events`;
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      section="events"
    >
      <main className="mx-auto max-w-240 px-4 pt-3 pb-12 md:px-8 lg:py-10">
        <CheckNotices check={check} wedding={dashboard.wedding} events={events} />
        <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
          <div>
            <h1 className="text-heading font-serif text-[32px] leading-10 lg:text-[44px] lg:leading-[52px]">
              Events
            </h1>
            <p className="text-muted mt-1">Every celebration, in order.</p>
          </div>
          {events.length > 0 && (
            <div className="grid md:block">
              <ButtonLink href={`${eventsPage}/new`} look="primary">
                Add event
              </ButtonLink>
            </div>
          )}
        </div>
        {events.length > 0 ? (
          <Days events={events} eventsPage={eventsPage} />
        ) : (
          <FirstEvent eventsPage={eventsPage} />
        )}
      </main>
    </TeamShell>
  );
}

type ListProps = { events: WeddingEvent[]; eventsPage: string };

function Days({ events, eventsPage }: ListProps) {
  const days = Map.groupBy(events, ({ day }) => day);
  return (
    <div className="mt-8 space-y-8 lg:mt-10 lg:space-y-10">
      {[...days].map(([day, sameDay]) => (
        <section key={day} aria-labelledby={`day-${day}`}>
          <div className="flex items-center gap-4">
            <h2
              id={`day-${day}`}
              className="text-heading text-lg font-semibold lg:font-serif lg:text-2xl lg:leading-8 lg:font-normal"
            >
              {day ? formatDayWithWeekday(day) : "Date to be decided"}
            </h2>
            <span aria-hidden className="bg-line/60 h-px flex-1" />
          </div>
          <ul className="mt-4 space-y-3.5">
            {sameDay.map((event) => (
              <li key={event.id}>
                <EventCard event={event} href={`${eventsPage}/${event.id}`} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function EventCard({ event, href }: { event: WeddingEvent; href: string }) {
  const isWedding = event.type === "wedding";
  return (
    <Link
      href={href}
      prefetch={false}
      className={`bg-card shadow-soft flex gap-4 rounded-xl border px-4 py-5 transition-colors md:gap-5 md:px-7 ${isWedding ? "border-gold hover:border-bronze" : "border-line hover:border-heading"}`}
    >
      <span
        aria-hidden
        className={`flex h-12 w-10 shrink-0 items-center justify-center rounded-t-full border ${isWedding ? "border-gold bg-gold-light/60 text-bronze" : "border-line bg-section text-main"}`}
      >
        <Arch className="h-5 w-3.5 border-[1.5px] border-current" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-heading text-xl leading-7 font-semibold wrap-anywhere">
          {event.name}{" "}
          {isWedding && (
            <span className="border-gold bg-gold-light/60 text-bronze ml-2 inline-block rounded-full border px-3 align-middle text-sm leading-6 font-medium">
              Main ceremony
            </span>
          )}
        </h3>
        <TimeAndVenue event={event} />
      </div>
      <Icon
        name="next"
        className={`size-5 self-center ${isWedding ? "text-bronze" : "text-placeholder"}`}
      />
    </Link>
  );
}

function FirstEvent({ eventsPage }: { eventsPage: string }) {
  return (
    <section
      className={`${cardClass} mx-auto mt-8 flex max-w-170 flex-col items-center px-5 py-10 text-center md:px-12 md:py-14 lg:mt-14 short:mt-8 short:py-10`}
    >
      <span aria-hidden className="border-main block border-b px-3">
        <span className="border-main flex h-32 w-24 items-end justify-center rounded-t-full border border-b-0">
          <span className="border-bronze/70 flex h-28 w-18 items-end justify-center rounded-t-full border border-b-0">
            <span className="border-line relative h-20 w-9 rounded-t-full border border-b-0">
              <span className="bg-gold absolute -top-4 left-1/2 size-1.5 -translate-x-1/2 rounded-full" />
            </span>
          </span>
        </span>
      </span>
      <h2 className="text-heading mt-8 font-serif text-[28px] leading-9 text-balance md:text-[32px] md:leading-10">
        Add your first celebration
      </h2>
      <p className="text-muted mt-2 max-w-md text-balance">
        Choose one to begin, or create your own. You can add the time and venue later.
      </p>
      <ul className="mt-7 flex flex-wrap justify-center gap-3">
        {EVENT_TYPES.map((type) => (
          <li key={type}>
            <Link
              href={`${eventsPage}/new?type=${type}`}
              prefetch={false}
              className={`flex min-h-11 items-center rounded-full border px-5 font-semibold transition-colors ${type === "custom" ? "border-gold bg-section text-bronze hover:border-bronze" : "border-line text-heading hover:border-heading"}`}
            >
              + {EVENT_NAMES[type] || "Your own event"}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
