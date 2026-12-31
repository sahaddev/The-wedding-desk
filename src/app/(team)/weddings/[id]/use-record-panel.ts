"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { type MouseEvent, useRef, useState } from "react";

/**
 * The page's address says which record is open, like `?expense=new`, so the Back button
 * closes the panel. The record stays as it was when the panel opened, even if someone
 * deletes it meanwhile.
 */
export function useRecordPanel<T extends { id: string }>(
  page: string,
  param: string,
  records: T[],
) {
  const asked = useSearchParams().get(param);
  const find = () => ({ asked, record: records.find(({ id }) => id === asked) });
  const [current, setCurrent] = useState(find);
  if (current.asked !== asked) setCurrent(find());
  const router = useRouter();
  const openedHere = useRef(false);
  const cameFrom = useRef<string>(null);

  const addressOf = (id: string) => `${page}?${param}=${id}`;
  const finish = () => {
    const from = cameFrom.current;
    openedHere.current = false;
    cameFrom.current = null;
    // Only the list's own address may be put back without Next.js. After a save, it would
    // otherwise keep an empty copy of the list, and going back to that never finishes.
    if (from) router.replace(from, { scroll: false });
    else window.history.replaceState(null, "", page);
  };
  const isMissing = asked !== null && asked !== "new" && !current.record;
  return {
    ...current,
    isMissing,
    isOpen: Boolean(current.asked) && !isMissing,
    /**
     * For a link that opens a record, or `new`. A link in another panel gives that panel's
     * address as `from`. This one then takes its place, and gives it back when it closes.
     */
    linkTo: (id: string, from: string | null = null) => ({
      href: addressOf(id),
      prefetch: false,
      onClick(event: MouseEvent) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openedHere.current = from === null;
        cameFrom.current = from;
        if (from) window.history.replaceState(null, "", addressOf(id));
        else window.history.pushState(null, "", addressOf(id));
      },
    }),
    /** Closes it without a change. */
    close() {
      if (cameFrom.current) {
        window.history.replaceState(null, "", cameFrom.current);
        cameFrom.current = null;
        return;
      }
      if (!openedHere.current) return finish();
      openedHere.current = false;
      window.history.back();
    },
    /** Closes it after a save. */
    finish,
  };
}
