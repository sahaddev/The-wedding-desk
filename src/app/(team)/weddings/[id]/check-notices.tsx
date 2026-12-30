import Link from "next/link";
import { formatDay, formatDayWithWeekday, nowIn } from "@/lib/dates";
import { isOver } from "@/modules/events/times";
import type { WeddingEvent } from "@/modules/events/types";
import type { Wedding } from "@/modules/weddings/weddings";
import { readChecks } from "./checks";
import { Notice } from "./notice";

const linkClass =
  "text-main hover:text-heading decoration-gold font-semibold underline underline-offset-4";

/** Reminders after a save, for as long as they still apply. */
export function CheckNotices({
  check,
  wedding: { id, weddingDate, timeZone },
  events,
}: {
  /** From the page's address. */
  check: string | string[] | undefined;
  wedding: Wedding;
  events: WeddingEvent[];
}) {
  const checks = readChecks(check);
  const eventsPage = `/weddings/${id}/events`;
  const now = nowIn(timeZone);
  const others = events.filter(
    (event) => event.type !== "wedding" && event.day && !isOver(event, now),
  );
  const withoutEnd = events.find(
    ({ type, startTime, endTime }) => type === "wedding" && startTime && !endTime,
  );
  const showsDate = checks.includes("date") && weddingDate !== null && others.length > 0;
  const showsEnd = checks.includes("end") && withoutEnd !== undefined;
  if (!showsDate && !showsEnd) return null;
  return (
    <Notice>
      {showsDate && (
        <div>
          <p>
            <strong className="text-heading font-semibold">
              The wedding is now on {formatDayWithWeekday(weddingDate)}.
            </strong>{" "}
            Your other events stayed where they were. Check if they need to move too:
          </p>
          <ul className="mt-1 flex flex-wrap gap-x-6">
            {others.map((event) => (
              <li key={event.id} className="py-1 wrap-anywhere">
                <Link
                  href={`${eventsPage}/${event.id}`}
                  prefetch={false}
                  className={linkClass}
                >
                  {event.name}
                </Link>
                , {formatDay(event.day!)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {showsEnd && (
        <p>
          <strong className="text-heading font-semibold">
            The Wedding event&apos;s end time was cleared,
          </strong>{" "}
          because it didn&apos;t fit the new start.{" "}
          <Link
            href={`${eventsPage}/${withoutEnd.id}/edit`}
            prefetch={false}
            className={linkClass}
          >
            Add a new end time
          </Link>
        </p>
      )}
    </Notice>
  );
}
