import type { Metadata } from "next";
import { indianToday } from "@/lib/dates";
import { requireUser } from "@/modules/auth/current-user";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { loadDashboard } from "../load-wedding";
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
  const weddings = await getMyWeddings(user.id);
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      onDashboard={false}
    >
      <main className="mx-auto max-w-280 px-4 pt-3 pb-4 md:px-8 md:pb-12 lg:py-10">
        <h1 className="text-heading font-serif text-[32px] leading-10 text-balance xl:text-[44px] xl:leading-[52px]">
          Edit wedding details
        </h1>
        <EditForm saved={dashboard.wedding} today={indianToday()} />
      </main>
    </TeamShell>
  );
}
