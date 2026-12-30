"use client";

import { type ReactNode, useState } from "react";
import { Field, FieldError, FieldLabel, inputClass } from "@/app/(auth)/form-parts";
import { cardClass } from "@/app/_home/ui";
import { describeZone, TIME_ZONES } from "@/lib/time-zones";
import type { WeddingDetails } from "@/modules/weddings/weddings";
import { describedBy, type FieldProps, TextAreaField, TimeField } from "../../fields";
import { DayField, type Mistakes } from "../../new/step-fields";
import type { DetailName } from "./details";

const pairClass = "grid items-start gap-5 md:grid-cols-2 md:gap-4";

/** The three groups of fields. `start` is only what they hold at first. */
export function EditFields({
  start,
  typed,
  edited,
  mistakes,
  today,
  startNote,
}: {
  start: WeddingDetails;
  typed: WeddingDetails;
  edited: ReadonlySet<DetailName>;
  mistakes: Mistakes;
  today: string;
  /** Shown under the start time. */
  startNote: string | false;
}) {
  const undecided = typed.weddingDate === null;
  const shared = (name: DetailName) => ({
    name,
    initial: start[name] ?? "",
    edited: edited.has(name),
    error: mistakes[name],
  });
  return (
    <div className="space-y-6">
      <Group title="The couple">
        <div className={pairClass}>
          <Field
            {...shared("brideName")}
            type="text"
            label="Bride's name"
            placeholder="Enter the bride's name"
            autoComplete="off"
            required
          />
          <Field
            {...shared("groomName")}
            type="text"
            label="Groom's name"
            placeholder="Enter the groom's name"
            autoComplete="off"
            required
          />
        </div>
        <p className="text-muted text-sm leading-[22px]">
          These names appear on your website and invitations.
        </p>
      </Group>

      <Group title="Date and time">
        <DayField
          today={today}
          saved={start.weddingDate}
          edited={edited.has("weddingDate")}
          error={mistakes.weddingDate}
        />
        <div className={pairClass}>
          <TimeField
            {...shared("startTime")}
            label="Start time"
            disabled={undecided}
            note={startNote}
          />
          <ZoneField {...shared("timeZone")} day={typed.weddingDate || today} />
        </div>
      </Group>

      <Group title="Place">
        <div className={pairClass}>
          <Field
            {...shared("city")}
            type="text"
            label="City"
            placeholder="Enter the city"
            autoComplete="off"
            required
          />
          <Field
            {...shared("venue")}
            type="text"
            label="Venue name"
            placeholder="Such as Lakeview Palace"
            autoComplete="off"
            optional
          />
        </div>
        <TextAreaField
          {...shared("address")}
          label="Full address"
          rows={2}
          placeholder="Street, landmark, postal code"
        />
        <Field
          {...shared("mapUrl")}
          type="url"
          label="Google Maps link"
          placeholder="https://maps.app.goo.gl/…"
          autoComplete="off"
          optional
        />
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${cardClass} space-y-5 p-5 md:p-8 md:short:p-6`}>
      <h2 className="text-heading font-serif text-2xl leading-8">{title}</h2>
      {children}
    </section>
  );
}

function ZoneField({ day, ...field }: FieldProps & { day: string }) {
  const { name, edited, error } = field;
  const [zone, setZone] = useState(field.initial);
  return (
    <div>
      <FieldLabel name={name} edited={edited}>
        Time zone
      </FieldLabel>
      <div className="relative">
        <select
          {...describedBy(field)}
          value={zone}
          onChange={(event) => setZone(event.target.value)}
          className={`${inputClass(Boolean(error), edited)} min-h-12.5 appearance-none truncate pr-10 short:min-h-10.5`}
        >
          {TIME_ZONES.map((id) => (
            <option key={id} value={id}>
              {describeZone(id, day)}
            </option>
          ))}
        </select>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-muted pointer-events-none absolute inset-y-0 right-3.5 my-auto size-4"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
      {error && <FieldError id={`${name}-note`}>{error}</FieldError>}
    </div>
  );
}
