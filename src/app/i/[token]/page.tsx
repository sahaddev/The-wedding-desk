import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Icon } from "@/app/(team)/weddings/[id]/icons";
import { cardClass } from "@/app/_home/ui";
import { Countdown } from "@/app/_site/countdown";
import { Jaali } from "@/app/_site/decor";
import {
  CouplePhoto,
  Frame,
  initials,
  MadeWith,
  Names,
  SiteHeading,
  SitePage,
  Story,
  WatchLive,
} from "@/app/_site/site";
import { RefreshOnReturn } from "@/app/refresh-on-return";
import {
  formatClockTime,
  formatDay,
  formatDayWithWeekday,
  formatTimes,
} from "@/lib/dates";
import { getFamilyPage } from "@/modules/invitations/family";
import type { FamilyEvent } from "@/modules/invitations/types";
import { isClassic } from "@/themes/themes";
import { EventList } from "./event-list";
import { FamilyPhotos } from "./family-photos";
import { ReplyForm } from "./reply-form";

// It names nobody, because chat apps and browsers keep a page's title.
export const metadata: Metadata = {
  title: "You’re invited | The Wedding Desk",
  description: "Open your invitation and tell the family if you can come.",
  robots: { index: false, follow: false },
  referrer: "no-referrer", // the address holds a secret
};

/**
 * One family's private page, which opens without an account: their invitation and replies,
 * then the couple's website. It works before the website is published.
 */
export default async function FamilyInvitationPage({ params }: PageProps<"/i/[token]">) {
  await connection();
  const { token } = await params;
  const now = new Date();
  const page = await getFamilyPage(token, now);
  if (!page) notFound();
  const { theme, familyName, brideName, groomName, weddingDate, city, events } = page;
  return (
    <SitePage theme={theme}>
      <main
        className={`mx-auto flex w-full max-w-120 grow flex-col gap-14 px-4 md:max-w-180 md:gap-20 md:px-6 ${theme === "red-gold" ? "pt-16 md:pt-24" : "pt-6 md:pt-12"}`}
      >
        <Frame
          theme={theme}
          shape="wideArch"
          className="px-5 pt-20 pb-12 md:px-16 md:pt-24 md:pb-16"
        >
          {theme === "modern" && <Jaali className="mb-7 size-10" />}
          <p className="text-muted max-w-58 text-balance wrap-anywhere md:max-w-100">
            Dear {familyName}, you’re invited
          </p>
          {page.couplePhotoUrl ? (
            <div className="mt-7 mb-3">
              <CouplePhoto site={page} />
            </div>
          ) : (
            <p
              aria-hidden
              className={`site-title mt-7 text-xl leading-7 ${isClassic(theme) ? "border-gold bg-section text-names flex size-17 items-center justify-center rounded-full border text-lg whitespace-nowrap" : "text-bronze tracking-[0.08em]"}`}
            >
              {initials(brideName, groomName)}
            </p>
          )}
          <Names brideName={brideName} groomName={groomName} className="mt-3" />
          <span aria-hidden className="bg-bronze/50 my-6 h-px w-12" />
          <p className="text-body font-medium text-balance wrap-anywhere">
            {weddingDate ? `${formatDay(weddingDate)}, ${city}` : city}
          </p>
        </Frame>

        <section aria-labelledby="events-title">
          <SiteHeading theme={theme} id="events-title">
            {events.length > 0
              ? "Your events"
              : "The details of the celebrations will appear here"}
          </SiteHeading>
          <EventList
            items={events.map((event) => ({
              id: event.id,
              name: event.name,
              isClosed: event.isClosed,
              card: <EventCard token={token} event={event} weddingDate={weddingDate} />,
            }))}
          />
        </section>
        <Story site={page} />
        {page.daySpan && (
          <Countdown daySpan={page.daySpan} now={now.getTime()} look="line" />
        )}
        <WatchLive site={page} place="family" />
        {page.albums.length > 0 && (
          <section aria-labelledby="photos-title">
            <SiteHeading theme={theme} id="photos-title">
              Photos
            </SiteHeading>
            <FamilyPhotos token={token} albums={page.albums} />
          </section>
        )}
        <MadeWith />
        <RefreshOnReturn />
      </main>
    </SitePage>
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
            className="site-title text-names text-[28px] leading-9 wrap-anywhere"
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
              Open map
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
