"use client";

import { useSearchParams } from "next/navigation";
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
  const openedHere = useRef(false);

  const addressOf = (id: string) => `${page}?${param}=${id}`;
  const finish = () => {
    openedHere.current = false;
    window.history.replaceState(null, "", page);
  };
  const isMissing = asked !== null && asked !== "new" && !current.record;
  return {
    ...current,
    isMissing,
    isOpen: Boolean(current.asked) && !isMissing,
    /** For a link that opens a record, or `new`. */
    linkTo: (id: string) => ({
      href: addressOf(id),
      prefetch: false,
      onClick(event: MouseEvent) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openedHere.current = true;
        window.history.pushState(null, "", addressOf(id));
      },
    }),
    /** Closes it without a change. */
    close() {
      if (!openedHere.current) return finish();
      openedHere.current = false;
      window.history.back();
    },
    finish,
  };
}
