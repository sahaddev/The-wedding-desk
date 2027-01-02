import type { Metadata } from "next";
import { requireUser } from "@/modules/auth/current-user";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { loadDashboard, loadVendorChoices, loadVendors } from "../load-wedding";
import { TeamShell } from "../team-shell";
import { VendorBoard } from "./vendor-board";

export const metadata: Metadata = {
  title: "Vendors | The Wedding Desk",
  robots: { index: false },
};

export default async function VendorsPage({
  params,
}: PageProps<"/weddings/[id]/vendors">) {
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const [weddings, vendors, choices] = await Promise.all([
    getMyWeddings(user.id),
    loadVendors(params),
    loadVendorChoices(params),
  ]);
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      section="vendors"
    >
      <main className="mx-auto max-w-280 px-4 pt-3 pb-12 max-md:pb-0 md:px-8 lg:py-10">
        <VendorBoard
          weddingId={dashboard.wedding.id}
          vendors={vendors}
          choices={choices}
        />
      </main>
    </TeamShell>
  );
}
