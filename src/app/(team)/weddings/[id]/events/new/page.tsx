import type { Metadata } from "next";
import { todayIn } from "@/lib/dates";
import { requireUser } from "@/modules/auth/current-user";
import { EVENT_TYPES, sharedDetails } from "@/modules/events/types";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { loadDashboard, loadEvents } from "../../load-wedding";
import { TeamShell } from "../../team-shell";
import { EventForm } from "../event-form";
import { FormPage } from "../form-page";

export const metadata: Metadata = {
  title: "Add an event | The Wedding Desk",
  robots: { index: false },
};

export default async function NewEventPage({
  params,
  searchParams,
}: PageProps<"/weddings/[id]/events/new">) {
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const [weddings, events, { type }] = await Promise.all([
    getMyWeddings(user.id),
    loadEvents(params),
    searchParams,
  ]);
  const { wedding } = dashboard;
  const hasWeddingEvent = events.some((event) => event.type === "wedding");
  const asked = EVENT_TYPES.find((value) => value === type) ?? "custom";
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      section="events"
      isInner
    >
      <FormPage title="Add an event">
        <EventForm
          weddingId={wedding.id}
          today={todayIn(wedding.timeZone)}
          timeZone={wedding.timeZone}
          firstType={asked === "wedding" && hasWeddingEvent ? "custom" : asked}
          wedding={sharedDetails(wedding)}
          hasWeddingEvent={hasWeddingEvent}
        />
      </FormPage>
    </TeamShell>
  );
}
