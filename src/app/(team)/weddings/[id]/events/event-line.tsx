import { formatTimes } from "@/lib/dates";
import type { WeddingEvent } from "@/modules/events/types";
import { Icon, type IconName } from "../icons";

/** An event's time and venue in one line, or two on a narrow screen. */
export function TimeAndVenue({ event }: { event: WeddingEvent }) {
  const { startTime, endTime, venue } = event;
  const accent = event.type === "wedding" ? "text-bronze" : "text-main";
  return (
    <div className="mt-1 flex flex-col gap-x-6 gap-y-1 text-[15px] leading-6 sm:flex-row sm:flex-wrap">
      <Fact icon="clock" accent={accent} missing="Time to be decided">
        {formatTimes(startTime, endTime)}
      </Fact>
      <Fact icon="place" accent={accent} missing="Venue to be decided">
        {venue}
      </Fact>
    </div>
  );
}

function Fact({
  icon,
  accent,
  missing,
  children,
}: {
  icon: IconName;
  accent: string;
  missing: string;
  children: string | null;
}) {
  return (
    <p
      className={`flex min-w-0 items-start gap-1.5 ${children ? "text-muted" : "text-placeholder"}`}
    >
      <Icon name={icon} className={`mt-0.75 size-4.5 ${children ? accent : ""}`} />
      <span className="min-w-0 wrap-anywhere">{children ?? missing}</span>
    </p>
  );
}
