"use client";

import Link from "next/link";
import { useState } from "react";
import { FieldError } from "@/app/(auth)/form-parts";
import { formatDayWithWeekday } from "@/lib/dates";
import { listNames, spellReply } from "@/modules/invitations/summary";
import type { InvitedEvent, Reply } from "@/modules/invitations/types";
import type { FieldProps } from "../../fields";
import { Icon } from "../icons";

/** The form holds the chosen events as one text, always in the same order. */
export const joinIds = (ids: Iterable<string>) => [...ids].sort().join(",");
export const splitIds = (text: string) => text.split(",").filter(Boolean);

export const readChosen = (form: HTMLFormElement) =>
  joinIds(new FormData(form).getAll("eventIds").map(String));

export function EventChoices({
  events,
  replies,
  eventsPage,
  onPick,
  ...field
}: FieldProps & {
  events: InvitedEvent[];
  /** What this family has already answered. */
  replies: Reply[];
  eventsPage: string;
  onPick: (eventIds: string) => void;
}) {
  const [chosen, setChosen] = useState(() => new Set(splitIds(field.initial)));
  const isAll = events.every(({ id }) => chosen.has(id));
  const losing = events
    .filter(({ id }) => !chosen.has(id))
    .flatMap(({ id, name }) => {
      const reply = replies.find(({ eventId }) => eventId === id);
      return reply ? `${name} (${spellReply(reply)})` : [];
    });

  function choose(ids: Set<string>) {
    setChosen(ids);
    onPick(joinIds(ids));
  }

  return (
    <fieldset aria-describedby={field.error ? "eventIds-note" : undefined}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <legend className="text-body float-left text-[15px] font-semibold">
          Invite them to
        </legend>
        {field.edited && (
          <span className="text-bronze mr-auto flex items-center gap-1.5 text-[13px] font-medium">
            <span aria-hidden className="bg-gold size-1.5 rounded-full" />
            Edited
          </span>
        )}
        {events.length > 1 && (
          <button
            type="button"
            onClick={() => choose(new Set(isAll ? [] : events.map(({ id }) => id)))}
            className="text-main hover:text-heading decoration-gold -my-2 -mr-1 px-1 py-2 text-[15px] font-semibold underline underline-offset-4"
          >
            {isAll ? "Clear all" : "Select all"}
          </button>
        )}
      </div>
      {events.length === 0 ? (
        <p className="border-line bg-card text-muted rounded-lg border px-4 py-3.5 text-[15px] leading-6">
          Add an event first, so you can invite families to it.{" "}
          <Link
            href={`${eventsPage}/new`}
            prefetch={false}
            className="text-main decoration-gold font-semibold underline underline-offset-4"
          >
            Add event
          </Link>
        </p>
      ) : (
        <ul
          className={`bg-card divide-line/60 divide-y overflow-hidden rounded-lg border ${field.error ? "border-error" : "border-line"}`}
        >
          {events.map(({ id, name, day, isClosed }, index) => (
            <li key={id}>
              <label className="hover:bg-section has-focus-visible:outline-main flex cursor-pointer items-center gap-3.5 px-4 py-3 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2">
                <input
                  type="checkbox"
                  name="eventIds"
                  value={id}
                  checked={chosen.has(id)}
                  onChange={({ target }) => {
                    const next = new Set(chosen);
                    if (target.checked) next.add(id);
                    else next.delete(id);
                    choose(next);
                  }}
                  aria-invalid={(index === 0 && Boolean(field.error)) || undefined}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className="border-line text-card peer-checked:bg-main peer-checked:border-main flex size-5.5 shrink-0 items-center justify-center rounded-md border-[1.5px] transition-colors"
                >
                  {chosen.has(id) && <Icon name="check" className="size-4" />}
                </span>
                <span className="min-w-0">
                  <span className="text-body block leading-6 font-medium wrap-anywhere">
                    {name}
                  </span>
                  <span className="text-muted block text-sm leading-5">
                    {day ? formatDayWithWeekday(day) : "Date to be decided"}
                    {isClosed && " (replies are closed)"}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {field.error && <FieldError id="eventIds-note">{field.error}</FieldError>}
      <p role="status" className="text-bronze text-sm leading-[22px] not-empty:mt-2">
        {losing.length > 0 &&
          `This family has replied about ${listNames(losing)}. ${losing.length === 1 ? "That reply" : "Those replies"} will be deleted when you save.`}
      </p>
    </fieldset>
  );
}
