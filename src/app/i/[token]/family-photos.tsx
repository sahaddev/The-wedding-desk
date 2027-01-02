"use client";

import Image from "next/image";
import { useState } from "react";
import { ErrorBanner } from "@/app/(auth)/form-parts";
import { usePhotoList } from "@/app/_photos/use-photo-list";
import { PhotoViewer } from "@/app/_photos/viewer";
import { FAMILY_PAGE, type FamilyAlbum } from "@/modules/photos/types";
import { getFamilyPhotoDownloadAction, getFamilyPhotosAction } from "./actions";

/** The approved photos of this family's events, one event at a time. */
export function FamilyPhotos({
  token,
  albums,
}: {
  token: string;
  albums: FamilyAlbum[];
}) {
  const [chosen, setChosen] = useState(albums[0]?.eventId);
  // The team can delete the photos of the chosen event, and its tab goes with them.
  const album = albums.find(({ eventId }) => eventId === chosen) ?? albums[0];
  if (!album) return null;
  return (
    <>
      <div
        role="group"
        aria-label="Show photos by event"
        className="mt-5 flex gap-2 py-1 max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none] md:flex-wrap md:justify-center"
      >
        {albums.map(({ eventId, name }) => {
          const isChosen = eventId === album.eventId;
          return (
            <button
              key={eventId}
              type="button"
              aria-pressed={isChosen}
              onClick={() => setChosen(eventId)}
              className={`focus-visible:outline-main rounded-round h-11 max-w-full shrink-0 truncate border px-5 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 max-md:first:ml-auto max-md:last:mr-auto ${isChosen ? "bg-main border-main text-card" : "bg-card border-line text-main hover:border-main"}`}
            >
              {name}
            </button>
          );
        })}
      </div>
      <Gallery key={album.eventId} token={token} album={album} />
    </>
  );
}

function Gallery({ token, album }: { token: string; album: FamilyAlbum }) {
  const { eventId, name } = album;
  const [open, setOpen] = useState<string | null>(null);
  const { photos, total, showMore, refreshLinks, pending, error } = usePhotoList(
    album,
    (page) => getFamilyPhotosAction(token, { eventId, ...page }),
    FAMILY_PAGE,
  );
  const hasMore = photos.length < total;

  function moveTo(index: number) {
    setOpen(photos[index]?.id ?? null);
    if (hasMore && index >= photos.length - 3) showMore();
  }

  return (
    <>
      <ul className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {photos.map((photo, index) => (
          <li key={photo.id}>
            <button
              type="button"
              aria-label={`Open photo ${index + 1} from ${name}`}
              onClick={() => moveTo(index)}
              className="focus-visible:outline-main bg-section block aspect-[4/5] w-full overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Image
                src={photo.thumbnailUrl}
                alt=""
                width={photo.width}
                height={photo.height}
                unoptimized
                onError={refreshLinks}
                className="size-full object-cover transition-transform duration-300 hover:scale-[1.03] motion-reduce:transition-none"
              />
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <div className="mt-5 *:mb-0">
          <ErrorBanner>
            We couldn’t load more photos. Check your connection and try again.
          </ErrorBanner>
        </div>
      )}
      {hasMore && (
        <button
          type="button"
          onClick={showMore}
          disabled={pending}
          className="border-main text-main hover:bg-main hover:text-card focus-visible:outline-main mx-auto mt-6 block rounded-lg border px-7 py-3 text-[15px] leading-5 font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-70"
        >
          {pending ? "Loading…" : "Show more"}
        </button>
      )}
      {open !== null && (
        <PhotoViewer
          photos={photos}
          total={total}
          index={photos.findIndex(({ id }) => id === open)}
          title={name}
          onMove={moveTo}
          onClose={() => setOpen(null)}
          onBroken={refreshLinks}
          getDownload={(photoId) => getFamilyPhotoDownloadAction(token, photoId)}
        />
      )}
    </>
  );
}
