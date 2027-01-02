"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { send } from "@/app/(team)/weddings/send";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError, Result } from "@/lib/result";
import type { Photo, PhotoList } from "@/modules/photos/types";

type Load = (page: { after: string | null; take: number }) => Promise<Result<PhotoList>>;

/**
 * Puts the newest photos from the server in front of the older ones that were loaded
 * here. What the server left out of that stretch has been deleted or moved. Photos can still
 * be missing behind it, so the list has to be loaded again with `loadBackTo`.
 */
export function mergeNewest(known: Photo[], { photos, total }: PhotoList): Photo[] {
  const last = photos.at(-1);
  if (!last || photos.length >= total) return photos;
  return [...photos, ...known.filter(({ id }) => id < last.id)];
}

/** Loads an album again without gaps, from the newest photo back to this one. */
export async function loadBackTo(
  oldest: string | undefined,
  load: Load,
  take: number,
): Promise<Result<PhotoList>> {
  const photos: Photo[] = [];
  for (;;) {
    const result = await load({ after: photos.at(-1)?.id ?? null, take });
    if (!result.ok) return result;
    photos.push(...result.data.photos);
    const last = photos.at(-1);
    const isBack = !oldest || !last || last.id <= oldest;
    if (isBack || result.data.photos.length < take) {
      return { ok: true, data: { photos, total: result.data.total } };
    }
  }
}

const MAX_TAKE = 500;
const REFRESH_EVERY_MS = 60_000;

/** An album that starts with what the page came with, and loads more when asked. */
export function usePhotoList(first: PhotoList, load: Load, pageSize: number) {
  const [list, setList] = useState(first);
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const refreshedAt = useRef(0);

  // The page came up to date by itself, such as after an upload.
  const [shown, setShown] = useState(first);
  /** Counts the times that older photos were kept, which may have gaps between them. */
  const [round, setRound] = useState(0);
  const closedRound = useRef(0);
  if (first !== shown) {
    const photos = mergeNewest(list.photos, first);
    setShown(first);
    setList({ photos, total: first.total });
    if (photos.length > first.photos.length) setRound(round + 1);
  }

  function reload(onError?: () => void) {
    const { photos } = list;
    const take = Math.min(MAX_TAKE, Math.max(pageSize, photos.length));
    startTransition(async () => {
      const result = await send(() => loadBackTo(photos.at(-1)?.id, load, take));
      startTransition(() => (result.ok ? setList(result.data) : onError?.()));
    });
  }

  const closeGaps = useEffectEvent(() => {
    if (!mayStart()) return;
    closedRound.current = round;
    // Without an answer, fewer photos are better than a gap that nobody can see.
    reload(() => setList(first));
  });
  useEffect(() => {
    if (!pending && closedRound.current !== round) closeGaps();
  }, [pending, round]);

  function showMore() {
    if (!mayStart()) return;
    setError(null);
    startTransition(async () => {
      const after = list.photos.at(-1)?.id ?? null;
      const result = await send(() => load({ after, take: pageSize }));
      startTransition(() => {
        if (!result.ok) return setError(result.error);
        setList(({ photos }) => {
          const known = new Set(photos.map(({ id }) => id));
          const added = result.data.photos.filter(({ id }) => !known.has(id));
          return { photos: [...photos, ...added], total: result.data.total };
        });
      });
    });
  }

  /** The links end after about an hour. A photo that doesn't load asks for new ones. */
  function refreshLinks() {
    if (Date.now() - refreshedAt.current < REFRESH_EVERY_MS || !mayStart()) return;
    refreshedAt.current = Date.now();
    reload();
  }

  /** Takes photos away that were just approved or deleted. The server sends the new total. */
  function remove(ids: string[]) {
    setList(({ photos, total }) => ({
      photos: photos.filter(({ id }) => !ids.includes(id)),
      total,
    }));
  }

  return { ...list, remove, showMore, refreshLinks, pending, error };
}
