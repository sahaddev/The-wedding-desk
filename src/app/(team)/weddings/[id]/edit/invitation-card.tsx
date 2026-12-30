import type { ReactNode } from "react";
import { Arch } from "@/app/_home/ui";
import {
  countdown,
  formatClockTime,
  formatDayWithWeekday,
  latestWeddingDay,
} from "@/lib/dates";
import { zoneLetters } from "@/lib/time-zones";
import type { WeddingDetails } from "@/modules/weddings/weddings";
import type { DetailName } from "./details";

/** The details as a wedding invitation: tall beside the form, shorter above it on phones. */
export function InvitationCard({
  details,
  edited,
  today,
}: {
  details: WeddingDetails;
  edited: ReadonlySet<DetailName>;
  today: string;
}) {
  const { brideName, groomName, weddingDate, startTime, timeZone, venue, city } = details;
  const isLikelyDate = weddingDate && weddingDate <= latestWeddingDay(today);
  const daysToGo = isLikelyDate ? countdown(weddingDate, timeZone) : null;
  const longest = Math.max(...[brideName, groomName].map((name) => name.length || 12));
  const nameSize =
    longest > 24 ? "xl:text-2xl" : longest > 11 ? "xl:text-[32px]" : "xl:text-[44px]";
  return (
    <div className="bg-card border-gold/70 shadow-soft rounded-xl border p-2 xl:p-3">
      <div className="border-gold rounded-lg border p-1 xl:p-1.5">
        <div className="bg-page border-gold/60 relative overflow-hidden rounded-md border px-4 py-5 text-center xl:px-7 xl:py-10 xl:short:py-6">
          <Corners />
          <div className="border-gold/80 flex flex-col items-center xl:min-h-110 xl:justify-center xl:rounded-t-full xl:border xl:px-4 xl:pt-20 xl:pb-8 xl:short:min-h-96 xl:short:pt-14 xl:short:pb-5">
            <Arch className="border-gold mb-3 h-9 w-7 border xl:hidden" />
            <p className="text-muted text-sm">Together with their families</p>
            <h3
              className={`text-heading mt-2 font-serif text-2xl leading-8 wrap-anywhere xl:mt-5 xl:leading-tight xl:short:mt-3 ${nameSize}`}
            >
              <span className="xl:block">
                <Name value={brideName} missing="Bride's name" />
                <Dot shown={edited.has("brideName")} />
              </span>{" "}
              <span className="text-bronze xl:block xl:text-2xl">&amp;</span>{" "}
              <span className="xl:block">
                <Name value={groomName} missing="Groom's name" />
                <Dot shown={edited.has("groomName")} />
              </span>
            </h3>
            <span
              aria-hidden
              className="bg-gold my-6 hidden h-px w-10 xl:block xl:short:my-4"
            />
            <div className="mt-2 space-y-1 xl:mt-0 xl:space-y-2 xl:short:space-y-1">
              <p className="text-body">
                {weddingDate ? formatDayWithWeekday(weddingDate) : "Date to be decided"}
                <Dot shown={edited.has("weddingDate")} />
              </p>
              {weddingDate && startTime ? (
                <p className="text-muted text-[15px]">
                  {formatClockTime(startTime)} {zoneLetters(timeZone, weddingDate)}
                  <Dot shown={edited.has("startTime") || edited.has("timeZone")} />
                </p>
              ) : null}
              <p className="text-body text-[15px] wrap-anywhere">
                {venue && `${venue}, `}
                <Name value={city} missing="City" />
                <Dot shown={edited.has("venue") || edited.has("city")} />
              </p>
            </div>
            {daysToGo && (
              <p className="border-line/60 bg-card text-main xl:text-bronze mt-3 rounded-full border px-3 py-1 text-sm font-medium xl:mt-6 xl:border-0 xl:bg-transparent xl:p-0 xl:short:mt-4">
                {daysToGo}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Name({ value, missing }: { value: string; missing: string }): ReactNode {
  return value || <span className="text-placeholder italic">{missing}</span>;
}

/** Marks a detail that has changed but isn't saved. */
function Dot({ shown }: { shown: boolean }) {
  if (!shown) return null;
  return (
    <span className="ml-2 inline-block align-middle">
      <span aria-hidden className="bg-gold block size-2 rounded-full" />
      <span className="sr-only">(not saved)</span>
    </span>
  );
}

const CORNERS = [
  "top-2 left-2",
  "top-2 right-2 -scale-x-100",
  "bottom-2 left-2 -scale-y-100",
  "right-2 bottom-2 -scale-100",
];

/** A small sprig of leaves in each corner. */
function Corners() {
  return CORNERS.map((place) => (
    <svg
      key={place}
      aria-hidden
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      className={`text-gold pointer-events-none absolute size-7 xl:size-11 ${place}`}
    >
      <path d="M4 44C4 20 20 4 44 4M4 30c5-1 8-4 8-9-5 0-8 4-8 9M30 4c-1 5-4 8-9 8 0-5 4-8 9-8M13 13c5 0 8 2 9 7-5 0-9-2-9-7" />
      <circle cx="26" cy="24" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  ));
}
