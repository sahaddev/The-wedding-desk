"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Stops a second click from sending the same thing again. `pending` alone can't, because
 * it only changes when the page is next drawn, and a second click can come before that.
 *
 * Call the result right before sending. It is true if nothing is being sent already.
 * After a true, `pending` must become true and then false again.
 */
export function useOneAtATime(pending: boolean): () => boolean {
  const isSending = useRef(false);
  useEffect(() => {
    if (!pending) isSending.current = false;
  }, [pending]);
  return useCallback(() => {
    if (isSending.current) return false;
    isSending.current = true;
    return true;
  }, []);
}
