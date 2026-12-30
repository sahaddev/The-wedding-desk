import type { Metadata } from "next";
import { todayIn } from "@/lib/dates";
import { requireUser } from "@/modules/auth/current-user";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { loadDashboard, loadEvent } from "../../../load-wedding";
import { TeamShell } from "../../../team-shell";
import { EventForm } from "../../event-form";
import { FormPage } from "../../form-page";

export const metadata: Metadata = {
  title: "Edit event | The Wedding Desk",
  robots: { index: false },
};

export default async function EditEventPage({
  params,
}: PageProps<"/weddings/[id]/events/[eventId]/edit">) {
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const [weddings, event] = await Promise.all([
    getMyWeddings(user.id),
    loadEvent(params),
  ]);
  const { wedding } = dashboard;
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      section="events"
      isInner
    >
      <FormPage title={`Edit ${event.name}`}>
        <EventForm
          weddingId={wedding.id}
          today={todayIn(wedding.timeZone)}
          timeZone={wedding.timeZone}
          saved={event}
        />
      </FormPage>
    </TeamShell>
  );
}
