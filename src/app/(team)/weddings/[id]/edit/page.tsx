import type { Metadata } from "next";
import { todayIn } from "@/lib/dates";
import { requireUser } from "@/modules/auth/current-user";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { loadDashboard, loadEvents } from "../load-wedding";
import { TeamShell } from "../team-shell";
import { EditForm } from "./edit-form";

export const metadata: Metadata = {
  title: "Edit wedding details | The Wedding Desk",
  robots: { index: false },
};

export default async function EditWeddingPage({
  params,
}: PageProps<"/weddings/[id]/edit">) {
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const [weddings, events] = await Promise.all([
    getMyWeddings(user.id),
    loadEvents(params),
  ]);
  const weddingEvent = events.find(({ type }) => type === "wedding");
  return (
    <TeamShell dashboard={dashboard} weddings={weddings} userName={user.name} isInner>
      <main className="mx-auto max-w-280 px-4 pt-3 pb-4 md:px-8 md:pb-12 lg:py-10">
        <h1 className="text-heading font-serif text-[32px] leading-10 text-balance xl:text-[44px] xl:leading-[52px]">
          Edit wedding details
        </h1>
        <EditForm
          saved={dashboard.wedding}
          today={todayIn(dashboard.wedding.timeZone)}
          eventEnd={weddingEvent?.endTime ?? null}
        />
      </main>
    </TeamShell>
  );
}
