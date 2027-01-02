import { useEffect } from "react";

// How many forms on the page hold something that isn't saved.
let count = 0;

/** Marks the page as holding unsaved input, so nothing refreshes it meanwhile. */
export function useUnsaved(when: boolean): void {
  useEffect(() => {
    if (!when) return;
    count++;
    return () => {
      count--;
    };
  }, [when]);
}

export const hasUnsaved = () => count > 0;
