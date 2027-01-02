"use client";

import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { UnsavedGuard } from "@/app/(team)/weddings/unsaved-guard";
import { ErrorBanner } from "@/app/(auth)/form-parts";
import type { FamilyEvent, ReplyStatus } from "@/modules/invitations/types";

/** An answer that was chosen and not saved yet. */
export type Draft = {
  status: ReplyStatus;
  /** 0 when they aren't coming, `null` when what was typed isn't a number. */
  headcount: number | null;
  /** Whether the family had answered before. */
  isChange: boolean;
};

const Drafts = createContext<{
  drafts: ReadonlyMap<string, Draft>;
  keep: (eventId: string, draft: Draft | null) => void;
}>({ drafts: new Map(), keep: () => {} });

/** The answer someone has chosen for an event. It outlives the form that asked. */
export function useDraft(eventId: string) {
  const { drafts, keep } = use(Drafts);
  return {
    draft: drafts.get(eventId) ?? null,
    keep: useCallback((draft: Draft | null) => keep(eventId, draft), [keep, eventId]),
  };
}

export const isSaved = (draft: Draft, reply: FamilyEvent["reply"]) =>
  draft.status === reply?.status && draft.headcount === reply.headcount;

type Item = { id: string; name: string; isClosed: boolean; card: ReactNode };

/**
 * The events of an invitation. The team can take one away while a family is answering
 * it. A message then takes its place, so nobody thinks that their answer was saved.
 */
export function EventList({ items }: { items: Item[] }) {
  const [drafts, setDrafts] = useState<ReadonlyMap<string, Draft>>(new Map());
  const keep = useCallback((eventId: string, draft: Draft | null) => {
    setDrafts((now) => {
      const next = new Map(now);
      if (draft) next.set(eventId, draft);
      else next.delete(eventId);
      return next;
    });
  }, []);
  const shared = useMemo(() => ({ drafts, keep }), [drafts, keep]);

  // Every event with an unsaved answer stays in its place, also after it is taken away.
  const [known, setKnown] = useState(items);
  const missing = known.filter(
    ({ id }) => drafts.has(id) && !items.some((item) => item.id === id),
  );
  const rows: (Item & { isGone?: boolean })[] = [...items];
  for (const item of missing) {
    rows.splice(known.indexOf(item), 0, { ...item, isGone: true });
  }
  if (known.map(({ id }) => id).join() !== rows.map(({ id }) => id).join()) {
    setKnown(rows);
  }

  // An answer that can't be sent any more isn't worth staying for.
  const isUnsent = items.some(({ id, isClosed }) => !isClosed && drafts.has(id));

  return (
    <Drafts value={shared}>
      <UnsavedGuard
        when={isUnsent}
        title="Leave without sending your reply?"
        stay="Stay here"
        goOn="Leave without sending"
      >
        The family won’t get the answer you chose. Press “Send reply” first.
      </UnsavedGuard>
      <ul className="mt-6 space-y-6">
        {rows.map(({ id, name, card, isGone }) => (
          <li key={id}>
            {isGone ? (
              <NotSaved>
                {name} is no longer part of your invitation, so your{" "}
                {drafts.get(id)?.isChange ? "change" : "reply"} wasn’t saved. Please call
                the family.
              </NotSaved>
            ) : (
              card
            )}
          </li>
        ))}
      </ul>
    </Drafts>
  );
}

/** Takes the place of a form whose answer can't be saved any more. */
export function NotSaved({ children }: { children: ReactNode }) {
  const message = useRef<HTMLDivElement>(null);
  useEffect(() => {
    message.current?.scrollIntoView({ block: "nearest" });
    // The form is gone, which would otherwise drop the keyboard.
    if (document.activeElement === document.body) message.current?.focus();
  }, []);
  return (
    <div ref={message} tabIndex={-1} className="scroll-my-6 outline-none *:mb-0">
      <ErrorBanner>{children}</ErrorBanner>
    </div>
  );
}
