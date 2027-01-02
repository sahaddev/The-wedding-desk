import type { Metadata } from "next";
import { requireUser } from "@/modules/auth/current-user";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { loadDashboard, loadTeam } from "../load-wedding";
import { TeamShell } from "../team-shell";
import { TeamBoard } from "./team-board";

export const metadata: Metadata = {
  title: "Team | The Wedding Desk",
  robots: { index: false },
};

export default async function TeamPage({ params }: PageProps<"/weddings/[id]/team">) {
  const user = await requireUser();
  // First, so that a manager gets nothing else either.
  const team = await loadTeam(params);
  const [dashboard, weddings] = await Promise.all([
    loadDashboard(params),
    getMyWeddings(user.id),
  ]);
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      section="team"
    >
      <main className="mx-auto max-w-240 px-4 pt-3 pb-24 md:px-8 lg:py-10 lg:pb-28">
        <TeamBoard weddingId={dashboard.wedding.id} team={team} />
      </main>
    </TeamShell>
  );
}
