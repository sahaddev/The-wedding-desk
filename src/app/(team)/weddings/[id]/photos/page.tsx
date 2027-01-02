import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { cardClass } from "@/app/_home/ui";
import { RefreshOnReturn } from "@/app/refresh-on-return";
import { formatDay } from "@/lib/dates";
import { requireUser } from "@/modules/auth/current-user";
import type { Album } from "@/modules/photos/types";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { buttonClass } from "../button-class";
import { addButtonClass, EmptyList } from "../empty-list";
import { Icon } from "../icons";
import { loadAlbums, loadDashboard } from "../load-wedding";
import { TeamShell } from "../team-shell";
import { QrButton } from "./qr-panel";
import { isFull, StorageBar, StorageFull } from "./storage-bar";

export const metadata: Metadata = {
  title: "Photos | The Wedding Desk",
  robots: { index: false },
};

export const inPhotos = (count: number) =>
  count === 1 ? "1 photo" : `${count.toLocaleString("en-IN")} photos`;

/** An album for each event, with the code that guests scan to add their photos. */
export default async function PhotosPage({ params }: PageProps<"/weddings/[id]/photos">) {
  await connection();
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const [weddings, { albums, storage }] = await Promise.all([
    getMyWeddings(user.id),
    loadAlbums(params),
  ]);
  const { id: weddingId, brideName, groomName } = dashboard.wedding;
  const page = `/weddings/${weddingId}/photos`;
  const total = albums.reduce((sum, { count }) => sum + count, 0);
  const filled = albums.filter(({ count }) => count > 0).length;
  const waiting = albums.filter((album) => album.waiting > 0);
  const waitingTotal = waiting.reduce((sum, album) => sum + album.waiting, 0);
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      section="photos"
    >
      <main className="mx-auto max-w-280 px-4 pt-3 pb-12 md:px-8 lg:py-10">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-heading font-serif text-[32px] leading-10 lg:text-[44px] lg:leading-[52px]">
              Photos
            </h1>
            <p className="text-muted mt-1">
              {total === 0
                ? "An album for each event, for your families to see."
                : `${inPhotos(total)} in ${filled === 1 ? "1 album" : `${filled} albums`}.`}
            </p>
          </div>
          {albums.length > 0 && <StorageBar storage={storage} />}
        </div>

        {isFull(storage) && <StorageFull limitBytes={storage.limitBytes} />}

        {waiting[0] && (
          <section className="bg-gold-light/50 border-gold mt-6 flex flex-col gap-4 rounded-xl border p-5 md:flex-row md:items-center md:justify-between md:px-6 md:py-4">
            <div className="flex items-center gap-4">
              <span className="bg-gold/70 text-heading flex size-11 shrink-0 items-center justify-center rounded-lg">
                <Icon name="photos" />
              </span>
              <h2 className="text-body text-lg leading-6 font-medium">
                {waitingTotal === 1
                  ? "1 guest photo is waiting for approval"
                  : `${waitingTotal.toLocaleString("en-IN")} guest photos are waiting for approval`}
              </h2>
            </div>
            <Link
              href={`${page}/${waiting[0].eventId}?show=waiting`}
              prefetch={false}
              className={buttonClass("primary")}
            >
              Review photos
            </Link>
          </section>
        )}

        {albums.length === 0 ? (
          <EmptyList
            icon="photos"
            title="No albums yet"
            text="Each event gets its own album and QR code. Add your first event to start."
          >
            <Link
              href={`/weddings/${weddingId}/events/new`}
              prefetch={false}
              className={addButtonClass}
            >
              <Icon name="add" className="size-4.5" />
              Add event
            </Link>
          </EmptyList>
        ) : (
          <ul className="mt-7 grid gap-5 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
            {albums.map((album) => (
              <AlbumCard
                key={album.eventId}
                album={album}
                weddingId={weddingId}
                couple={`${brideName} & ${groomName}`}
                href={`${page}/${album.eventId}`}
              />
            ))}
          </ul>
        )}
        <RefreshOnReturn />
      </main>
    </TeamShell>
  );
}

function AlbumCard({
  album: { eventId, name, day, count, waiting, cover, qrLink },
  weddingId,
  couple,
  href,
}: {
  album: Album;
  weddingId: string;
  couple: string;
  href: string;
}) {
  return (
    <li className={`${cardClass} flex flex-col p-3.5`}>
      <div className="aspect-[4/3] overflow-hidden rounded-lg">
        {cover ? (
          <Image
            src={cover.thumbnailUrl}
            alt=""
            width={cover.width}
            height={cover.height}
            unoptimized
            loading="eager"
            className="bg-section size-full object-cover"
          />
        ) : (
          <div className="bg-section border-line text-muted flex size-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed text-[15px]">
            <span className="border-line bg-card text-main flex h-16 w-12 items-center justify-center rounded-t-full border">
              <Icon name="photos" />
            </span>
            {waiting > 0 ? "Waiting for your approval" : "No photos yet"}
          </div>
        )}
      </div>
      <div className="flex grow flex-col px-2 pt-5 pb-2">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-heading min-w-0 font-serif text-2xl leading-8 wrap-anywhere">
            {name}
          </h2>
          {waiting > 0 && (
            <span className="bg-gold-light text-body mt-1 shrink-0 rounded-full px-2.5 text-sm leading-6 font-medium">
              {waiting.toLocaleString("en-IN")} waiting
            </span>
          )}
        </div>
        <p className="text-muted mt-1 mb-5 text-[15px] leading-6">
          {day ? formatDay(day) : "Date to be decided"}
          {count > 0 && ` • ${inPhotos(count)}`}
        </p>
        <div className="border-line/60 mt-auto grid grid-cols-2 gap-2.5 border-t pt-4">
          <Link
            href={href}
            prefetch={false}
            aria-label={`Open the ${name} album`}
            className={`${buttonClass("primary")} !px-2 !py-2.5`}
          >
            Open album
          </Link>
          <QrButton
            weddingId={weddingId}
            eventId={eventId}
            eventName={name}
            couple={couple}
            link={qrLink}
            className={`${buttonClass("row")} !px-2`}
          />
        </div>
      </div>
    </li>
  );
}
