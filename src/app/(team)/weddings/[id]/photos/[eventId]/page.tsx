import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { RefreshOnReturn } from "@/app/refresh-on-return";
import { requireUser } from "@/modules/auth/current-user";
import { getMyWeddings } from "@/modules/weddings/weddings";
import { Icon } from "../../icons";
import { loadAlbum, loadDashboard } from "../../load-wedding";
import { TeamShell } from "../../team-shell";
import { AlbumBoard } from "./album-board";

export const metadata: Metadata = {
  title: "Album | The Wedding Desk",
  robots: { index: false },
};

export default async function AlbumPage({
  params,
  searchParams,
}: PageProps<"/weddings/[id]/photos/[eventId]">) {
  await connection();
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const part = (await searchParams).show === "waiting" ? "pending" : "approved";
  // Before reading, so "Approve all" can't include a photo that this list misses.
  const seenAt = new Date().toISOString();
  const [weddings, album] = await Promise.all([
    getMyWeddings(user.id),
    loadAlbum(params, part),
  ]);
  const { id: weddingId, brideName, groomName } = dashboard.wedding;
  const { eventId } = await params;
  return (
    <TeamShell
      dashboard={dashboard}
      weddings={weddings}
      userName={user.name}
      section="photos"
      isInner
    >
      <main className="mx-auto max-w-280 px-4 pt-3 pb-28 md:px-8 lg:pt-10">
        <Link
          href={`/weddings/${weddingId}/photos`}
          prefetch={false}
          className="text-muted hover:text-heading -ml-1 inline-flex items-center gap-1.5 px-1 py-2 text-[15px] font-medium"
        >
          <Icon name="back" className="size-4.5" />
          Photos
        </Link>
        <AlbumBoard
          weddingId={weddingId}
          eventId={eventId}
          couple={`${brideName} & ${groomName}`}
          part={part}
          album={album}
          seenAt={seenAt}
        />
        <RefreshOnReturn />
      </main>
    </TeamShell>
  );
}
