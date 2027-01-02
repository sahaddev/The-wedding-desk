import type { Metadata } from "next";
import { connection } from "next/server";
import { RefreshOnReturn } from "@/app/refresh-on-return";
import { requireUser } from "@/modules/auth/current-user";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { loadDashboard, loadWebsite } from "../load-wedding";
import { TeamShell } from "../team-shell";
import { WebsiteEditor } from "./website-editor";

export const metadata: Metadata = {
  title: "Website | The Wedding Desk",
  robots: { index: false },
};

export default async function WebsitePage({
  params,
}: PageProps<"/weddings/[id]/website">) {
  await connection();
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const [weddings, website] = await Promise.all([
    getMyWeddings(user.id),
    loadWebsite(params),
  ]);
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      section="website"
    >
      <main className="mx-auto max-w-280 px-4 pt-3 pb-4 md:px-8 md:pb-12 lg:py-10">
        <WebsiteEditor
          wedding={dashboard.wedding}
          saved={website}
          now={new Date().getTime()}
        />
        <RefreshOnReturn />
      </main>
    </TeamShell>
  );
}
