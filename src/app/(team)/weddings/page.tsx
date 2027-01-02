import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink, cardClass } from "@/app/_home/ui";
import { countdown, formatDay } from "@/lib/dates";
import { requireUser } from "@/modules/auth/current-user";
import { getRemovals } from "@/modules/team/team";
import { getMyWeddings, lacksOwnWedding } from "@/modules/weddings/weddings";
import { RemovalNotice } from "./removal-notice";
import { TeamHeader } from "./team-header";

export const metadata: Metadata = {
  title: "Your weddings | The Wedding Desk",
  robots: { index: false },
};

/**
 * Where login leads. Most people go straight on: to onboarding without a wedding, or to
 * the dashboard of their only one. The list is for people in several weddings' teams.
 */
export default async function WeddingsPage() {
  const user = await requireUser();
  const weddings = await getMyWeddings(user.id);
  const [first, ...others] = weddings;
  if (!first) redirect("/weddings/new");
  if (others.length === 0) redirect(`/weddings/${first.id}`);
  const removals = await getRemovals(user.id);
  return (
    <>
      <TeamHeader />
      <main className="mx-auto max-w-280 px-6 py-12 md:py-20">
        <RemovalNotice removals={removals} />
        <h1 className="text-heading font-serif text-[32px] leading-10 text-balance wrap-anywhere md:text-[44px] md:leading-[52px]">
          Welcome, {user.name}
        </h1>
        <h2 className="text-heading mt-10 text-lg font-semibold">Your weddings</h2>
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {weddings.map(({ id, brideName, groomName, city, weddingDate, timeZone }) => (
            <li key={id}>
              <Link
                href={`/weddings/${id}`}
                prefetch={false}
                className={`${cardClass} hover:border-heading block h-full p-6 transition-colors`}
              >
                <p className="text-heading font-serif text-2xl leading-8 wrap-anywhere">
                  {brideName} &amp; {groomName}
                </p>
                <p className="text-muted mt-2 wrap-anywhere">
                  {weddingDate ? `${city}, ${formatDay(weddingDate)}` : city}
                </p>
                <p className="text-bronze mt-4 font-semibold">
                  {weddingDate
                    ? countdown(weddingDate, timeZone)
                    : "Date not decided yet"}
                </p>
              </Link>
            </li>
          ))}
        </ul>
        {lacksOwnWedding(weddings) && (
          <div className="mt-8 flex">
            <ButtonLink href="/weddings/new" look="outline">
              Create your own wedding
            </ButtonLink>
          </div>
        )}
      </main>
    </>
  );
}
