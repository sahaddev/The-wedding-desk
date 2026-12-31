"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import icon from "./icon.png";
import { hasUnsaved } from "./unsaved";

const ENOUGH_MS = 10_000;
const TRY_AGAIN_MS = 10_000;

/**
 * Brings a page up to date when someone comes back to its tab. Without it, a page left
 * open overnight still shows yesterday's countdown and replies.
 *
 * When a refresh fails, Next.js loads the whole page again, which would drop what someone
 * has typed. So this waits for a connection that really works, and leaves a page with
 * unsaved input alone. Saving brings the page up to date by itself. After leaving a form
 * without saving, the next return does it. Not at once, because a refresh in the middle
 * of closing a panel makes Next.js load the whole page too.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    let leftAt = 0;
    let isDue = false;
    let isTrying = false;
    let isGone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const mayRefresh = () =>
      isDue &&
      !isGone &&
      !hasUnsaved() &&
      navigator.onLine &&
      document.visibilityState === "visible";

    async function tryRefresh() {
      if (isTrying || !mayRefresh()) return;
      isTrying = true;
      const isReached = await canReachSite();
      isTrying = false;
      if (!mayRefresh()) return; // someone may have started typing meanwhile
      if (!isReached) {
        clearTimeout(timer);
        timer = setTimeout(tryRefresh, TRY_AGAIN_MS);
        return;
      }
      isDue = false;
      router.refresh();
    }

    function onChange() {
      if (document.visibilityState === "hidden") {
        leftAt = Date.now();
        return;
      }
      if (Date.now() - leftAt > ENOUGH_MS) isDue = true;
      tryRefresh();
    }
    // The Back button can bring back a page exactly as it was.
    function onShow(event: PageTransitionEvent) {
      if (event.persisted) isDue = true;
      tryRefresh();
    }
    document.addEventListener("visibilitychange", onChange);
    window.addEventListener("pageshow", onShow);
    window.addEventListener("online", tryRefresh);
    return () => {
      isGone = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onChange);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("online", tryRefresh);
    };
  }, [router]);
  return null;
}

/** A browser can say that it is online before anything gets through. */
async function canReachSite(): Promise<boolean> {
  try {
    const signal = AbortSignal.timeout(8_000);
    return (await fetch(icon.src, { method: "HEAD", cache: "no-store", signal })).ok;
  } catch {
    return false;
  }
}
