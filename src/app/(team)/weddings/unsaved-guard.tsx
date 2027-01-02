"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useUnsaved } from "@/app/unsaved";
import { QuestionDialog } from "./question-dialog";

/** Marks a form that takes the person away from the page, such as "Log out". */
export const LEAVES_PAGE = { "data-leaves-page": true };

/** Another part of this same page, which keeps everything that was typed. */
function isThisPage(url: string): boolean {
  const { origin, pathname, search } = new URL(url, location.href);
  return (
    origin === location.origin &&
    pathname === location.pathname &&
    search === location.search
  );
}

/**
 * Asks before someone leaves with unsaved changes: by a link, the Back button, logging
 * out, or closing the tab, where the browser asks in its own words. Pages that go
 * somewhere themselves after saving aren't stopped.
 */
export function UnsavedGuard({
  when,
  title = "Leave without saving?",
  stay = "Keep editing",
  goOn = "Leave without saving",
  onLeave,
  children = "What you changed on this page will be lost.",
}: {
  when: boolean;
  title?: string;
  stay?: string;
  goOn?: string;
  /** Runs as soon as they choose to leave, which can be a while before the page goes. */
  onLeave?: () => void;
  children?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const isLeaving = useRef(false);
  const leave = useRef<() => void>(null);
  const router = useRouter();
  useUnsaved(when);

  const ask = useCallback((event: Event, goOn: () => void) => {
    event.preventDefault();
    event.stopPropagation();
    leave.current = goOn;
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (!when) return;
    isLeaving.current = false;

    function onUnload(event: BeforeUnloadEvent) {
      if (!isLeaving.current) event.preventDefault();
    }
    function onClick(event: MouseEvent) {
      const link = (event.target as Element).closest?.<HTMLAnchorElement>("a[href]");
      const opensElsewhere =
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        (link?.target && link.target !== "_self");
      if (!link || opensElsewhere || link.origin !== location.origin) return;
      if (isThisPage(link.href)) return;
      ask(event, () => router.push(link.href));
    }
    function onSubmit(event: Event) {
      const form = event.target as HTMLFormElement;
      if (isLeaving.current || !("leavesPage" in form.dataset)) return;
      ask(event, () => {
        form.requestSubmit();
        isLeaving.current = false; // logging out can fail, and then the page stays
      });
    }
    // Back and Forward. Browsers without this feature leave without asking.
    function onNavigate(event: NavigateEvent) {
      if (isLeaving.current || event.navigationType !== "traverse") return;
      if (!event.cancelable) return;
      if (event.destination.url && isThisPage(event.destination.url)) return;
      const { key } = event.destination;
      ask(event, () => window.navigation.traverseTo(key));
    }

    // These run before React and the links themselves see the click.
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    const navigation = "navigation" in window ? window.navigation : null;
    navigation?.addEventListener("navigate", onNavigate);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      navigation?.removeEventListener("navigate", onNavigate);
    };
  }, [when, ask, router]);

  return (
    <QuestionDialog
      ref={dialog}
      title={title}
      stay={stay}
      goOn={goOn}
      onGoOn={() => {
        dialog.current?.close();
        isLeaving.current = true;
        onLeave?.();
        leave.current?.();
      }}
    >
      {children}
    </QuestionDialog>
  );
}

/**
 * Notices a date or time that is only partly filled in. Browsers report it as empty, so
 * comparing the answers can't find it. Put the handlers on the form.
 */
export function useUnfinished() {
  const [isUnfinished, setIsUnfinished] = useState(false);
  const check = ({ currentTarget }: { currentTarget: HTMLFormElement }) =>
    setIsUnfinished(
      [...currentTarget.querySelectorAll("input")].some(
        (input) => input.validity.badInput,
      ),
    );
  return { isUnfinished, setIsUnfinished, handlers: { onKeyUp: check, onBlur: check } };
}
