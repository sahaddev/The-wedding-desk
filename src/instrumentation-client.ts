import { LEAVING_EVENT } from "./lib/leaving-event";

/**
 * Next.js calls this when someone starts to go to another page. While something is being
 * saved, it holds that step until the save ends, and the address doesn't change before.
 * `useStillOpen` listens, so a late result doesn't undo where they are going.
 */
export function onRouterTransitionStart(url: string): void {
  window.dispatchEvent(new CustomEvent(LEAVING_EVENT, { detail: url }));
}
