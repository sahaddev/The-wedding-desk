"use client";

import { useEffect, useRef } from "react";
import { LEAVING_EVENT } from "@/lib/leaving-event";

/**
 * Tells a panel whether it is still what the person sees. A save can finish after they
 * have left, or while they are leaving, and must not close or change what is open by then.
 * A panel is open at a full address. A whole page only has a `pathname`, because messages
 * on it can change the rest.
 */
export function useStillOpen(part: "href" | "pathname" = "href"): () => boolean {
  const address = useRef<string>(null);
  useEffect(() => {
    address.current = window.location[part];
    function onLeaving(event: Event) {
      const { detail } = event as CustomEvent<string>;
      const next = new URL(detail, window.location.href);
      if (next[part] !== address.current) address.current = null;
    }
    window.addEventListener(LEAVING_EVENT, onLeaving);
    return () => {
      address.current = null;
      window.removeEventListener(LEAVING_EVENT, onLeaving);
    };
  }, [part]);
  return () => address.current === window.location[part];
}
