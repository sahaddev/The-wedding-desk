import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Icon } from "@/app/(team)/weddings/[id]/icons";
import { cardClass } from "@/app/_home/ui";
import { RefreshOnReturn } from "@/app/refresh-on-return";
import {
  formatClockTime,
  formatDay,
  formatDayWithWeekday,
  formatTimes,
} from "@/lib/dates";
import { getFamilyPage } from "@/modules/invitations/family";
import type { FamilyEvent } from "@/modules/invitations/types";
import { EventList } from "./event-list";
import { ArchFrame, MadeWith } from "./parts";
import { ReplyForm } from "./reply-form";

// It names nobody, because chat apps and browsers keep a page's title.
export const metadata: Metadata = {
  title: "You’re invited | The Wedding Desk",
  description: "Open your invitation and tell the family if you can come.",
  robots: { index: false, follow: false },
  referrer: "no-referrer", // the address holds a secret
};

/** One family's invitation. It opens without an account. */
export default async function FamilyInvitationPage({ params }: PageProps<"/i/[token]">) {
  await connection();
  const { token } = await params;
  const page = await getFamilyPage(token);
  if (!page) notFound();
  const { familyName, brideName, groomName, weddingDate, city, countdown, events } = page;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-120 flex-col px-4 pt-6 md:max-w-180 md:px-6 md:pt-12">
      <ArchFrame>
        <p className="text-main font-medium wrap-anywhere">Dear {familyName}</p>
        <span aria-hidden className="bg-bronze/40 my-5 h-px w-10" />
        <p className="text-muted max-w-58 text-[15px] leading-6 text-balance md:max-w-none md:text-base">
          With joy, we invite you to the wedding of
        </p>
        <h1 className="text-main mt-5 font-serif text-[36px] leading-11 tracking-tight text-balance wrap-anywhere md:text-[52px] md:leading-15">
          {brideName} &amp; {groomName}
        </h1>
        <p className="text-body mt-5 text-balance wrap-anywhere">
          {weddingDate ? `${formatDay(weddingDate)}, ${city}` : city}
        </p>
        {countdown && (
          <p className="border-bronze/40 bg-section text-bronze mt-7 rounded-full border px-4 py-1.5 text-sm leading-5 font-medium">
            {countdown}
          </p>
        )}
      </ArchFrame>

      <section aria-labelledby="events-title" className="mt-12">
        <h2
          id="events-title"
          className="text-main text-center font-serif text-2xl leading-8 text-balance"
        >
          {events.length > 0
            ? "You’re invited to"
            : "The details of the celebrations will appear here"}
        </h2>
        <EventList
          items={events.map((event) => ({
            id: event.id,
            name: event.name,
            card: <EventCard token={token} event={event} weddingDate={weddingDate} />,
          }))}
        />
      </section>
      <MadeWith />
      <RefreshOnReturn />
    </main>
  );
}

function EventCard({
  token,
  event,
  weddingDate,
}: {
  token: string;
  event: FamilyEvent;
  weddingDate: string | null;
}) {
  const { id, name, day, startTime, endTime, zone, venue, mapUrl, schedule } = event;
  const time = formatTimes(startTime, endTime, zone ?? undefined) ?? "Time to be decided";
  return (
    <article
      aria-labelledby={`event-${id}`}
      className={`${cardClass} flex flex-col gap-6 p-6 md:p-8`}
    >
      <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between md:gap-8">
        <div className="min-w-0">
          <h3
            id={`event-${id}`}
            className="text-main font-serif text-[28px] leading-9 wrap-anywhere"
          >
            {name}
          </h3>
          <p className="text-body mt-2">
            {day ? (
              <>
                <span className="whitespace-nowrap">{shortenYear(day, weddingDate)}</span>
                {" • "}
                <span className={startTime ? "" : "text-muted"}>{time}</span>
              </>
            ) : (
              <span className="text-muted">Date and time to be decided</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 md:max-w-1/2 md:flex-col md:items-end md:pt-1.5 md:text-right">
          <span className="text-muted min-w-0 text-[15px] leading-6 wrap-anywhere">
            {venue ?? (mapUrl ? "" : "Venue to be decided")}
          </span>
          {mapUrl && (
            <a
              href={mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-main hover:text-heading decoration-bronze/60 -my-1 inline-flex items-center gap-1 py-2 text-[15px] leading-5 font-medium underline underline-offset-4"
            >
              Open in Maps
              <Icon name="open" className="size-4" />
            </a>
          )}
        </div>
      </div>

      {schedule.length > 0 && (
        <ul
          aria-label="Timings"
          className="border-line/60 grid gap-3 border-t pt-5 md:grid-cols-3"
        >
          {schedule.map(({ time: at, title, isNextDay }, index) => (
            <li
              key={index}
              className="md:border-line/60 md:bg-section flex gap-3 text-[15px] leading-6 md:flex-col md:gap-0 md:rounded-lg md:border md:px-4 md:py-3"
            >
              <span
                aria-hidden
                className="bg-bronze mt-2.25 size-1.5 shrink-0 rounded-full md:hidden"
              />
              <span className="text-body md:text-muted shrink-0 whitespace-nowrap md:text-sm">
                {formatClockTime(at)}
                {isNextDay && " (next\u00A0day)"}
              </span>
              <span className="text-body min-w-0 wrap-anywhere">{title}</span>
            </li>
          ))}
        </ul>
      )}

      <ReplyForm token={token} event={event} />
    </article>
  );
}

/** The year is already at the top of the page, unless this event is in another one. */
const shortenYear = (day: string, weddingDate: string | null) =>
  weddingDate?.slice(0, 4) === day.slice(0, 4)
    ? formatDayWithWeekday(day).replace(/ \d{4}$/, "")
    : formatDayWithWeekday(day);
