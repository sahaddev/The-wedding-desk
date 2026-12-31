"use client";

import { type ReactNode, useEffect, useState } from "react";
import { splitTimeLeft, type WeddingDaySpan } from "@/lib/dates";

const UNITS = ["days", "hours", "minutes"] as const;

const nameUnit = (unit: (typeof UNITS)[number], count: number) =>
  count === 1 ? unit.slice(0, -1) : unit;

/** The time now, which moves on by itself while the page is open. */
function useNow(atOpening: number): number {
  const [now, setNow] = useState(atOpening);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick);
    const timer = setInterval(tick, 5_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  return now;
}

/**
 * The time left until the wedding day begins where the wedding is. It is gone once the day
 * is over. `now` comes from the server, so both draw the same numbers at first.
 */
export function Countdown({
  daySpan,
  now: atOpening,
  look,
}: {
  daySpan: WeddingDaySpan;
  now: number;
  /** Three figures on the website, one line on a family's page. */
  look: "figures" | "line";
}) {
  const now = useNow(atOpening);
  if (now >= daySpan.endsAt) return null;
  const left = now < daySpan.startsAt ? splitTimeLeft(daySpan.startsAt - now) : null;

  if (!left || look === "line") {
    return (
      <Box look="line">
        <p className="site-title text-names text-2xl leading-8 text-balance">
          {left
            ? UNITS.map(
                (unit) => `${format(left[unit])} ${nameUnit(unit, left[unit])}`,
              ).join(", ")
            : "Today is the day"}
        </p>
      </Box>
    );
  }
  return (
    <Box look="figures">
      <dl className="divide-line/70 grid grid-cols-3 divide-x text-center">
        {UNITS.map((unit) => (
          <div key={unit} className="flex flex-col-reverse gap-1 px-2 @2xl:px-6">
            <dt className="text-muted text-[13px] leading-[18px] font-medium">
              {nameUnit(unit, left[unit])}
            </dt>
            <dd className="site-title text-names text-[30px] leading-[38px] @2xl:text-[44px] @2xl:leading-[52px]">
              {format(left[unit])}
            </dd>
          </div>
        ))}
      </dl>
    </Box>
  );
}

const format = (count: number) => count.toLocaleString("en-IN");

const boxes = {
  figures:
    "border-bronze/40 @2xl:border-line @2xl:bg-card @2xl:shadow-soft border-y py-7 @2xl:rounded-xl @2xl:border @2xl:p-10",
  line: "bg-card shadow-soft border-line rounded-xl border px-6 py-8 text-center",
};

const Box = ({ look, children }: { look: keyof typeof boxes; children: ReactNode }) => (
  <section aria-label="Countdown to the wedding day" className={boxes[look]}>
    {children}
  </section>
);
