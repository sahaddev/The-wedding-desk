import type { Metadata } from "next";
import { RefreshOnReturn } from "@/app/refresh-on-return";
import { requireUser } from "@/modules/auth/current-user";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { loadDashboard, loadInvitations } from "../load-wedding";
import { TeamShell } from "../team-shell";
import { InvitationBoard } from "./invitation-board";

export const metadata: Metadata = {
  title: "Invitations | The Wedding Desk",
  robots: { index: false },
};

export default async function InvitationsPage({
  params,
}: PageProps<"/weddings/[id]/invitations">) {
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const [weddings, { invitations, events }] = await Promise.all([
    getMyWeddings(user.id),
    loadInvitations(params),
  ]);
  const { id, brideName, groomName } = dashboard.wedding;
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      section="invitations"
    >
      <main className="mx-auto max-w-280 px-4 pt-3 pb-12 max-md:pb-0 md:px-8 lg:py-10">
        <InvitationBoard
          weddingId={id}
          couple={`${brideName} & ${groomName}`}
          invitations={invitations}
          events={events}
        />
        <RefreshOnReturn />
      </main>
    </TeamShell>
  );
}
