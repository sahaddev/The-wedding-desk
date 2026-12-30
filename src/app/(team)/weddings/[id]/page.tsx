import type { Metadata } from "next";
import Link from "next/link";
import { Arch, ButtonLink, cardClass } from "@/app/_home/ui";
import { countdown, formatDay } from "@/lib/dates";
import { requireUser } from "@/modules/auth/current-user";
import { getMyWeddings, type Wedding } from "@/modules/weddings/weddings";
import { Icon, type IconName } from "./icons";
import { loadDashboard } from "./load-wedding";
import { TeamShell } from "./team-shell";

export const metadata: Metadata = {
  title: "Dashboard | The Wedding Desk",
  robots: { index: false },
};

/**
 * Only the wedding's own details are real so far. The other cards say what will appear
 * there, without figures, until their features are built.
 */
export default async function DashboardPage({ params }: PageProps<"/weddings/[id]">) {
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const weddings = await getMyWeddings(user.id);
  const { id, brideName, groomName, weddingDate, city } = dashboard.wedding;
  const editPage = `/weddings/${id}/edit`;
  return (
    <TeamShell dashboard={dashboard} weddings={weddings} userName={user.name}>
      <main className="mx-auto max-w-280 px-4 pt-3 pb-12 md:px-8 lg:py-10">
        <div className="flex flex-col items-start gap-4 md:flex-row md:items-end md:justify-between md:gap-6">
          <div>
            <h1 className="text-heading font-serif text-[32px] leading-10 text-balance wrap-anywhere lg:text-[44px] lg:leading-[52px]">
              {brideName} &amp; {groomName}
            </h1>
            <p className="text-muted mt-1 wrap-anywhere">
              {weddingDate ? `${city} • ${formatDay(weddingDate)}` : city}
            </p>
          </div>
          <div className="shrink-0">
            <ButtonLink href={editPage} look="outline">
              Edit details
            </ButtonLink>
          </div>
        </div>

        <div
          className={`mt-6 grid gap-3 md:gap-6 lg:mt-8 ${dashboard.seesExpenses ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}
        >
          <CountdownCard wedding={dashboard.wedding} editPage={editPage} />
          <SummaryCard title="Families invited" />
          <SummaryCard title="Tasks to finish" />
          {dashboard.seesExpenses && <SummaryCard title="Total spent" />}
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-12">
          <Panel
            title="Upcoming events"
            icon="events"
            heading="Every celebration, in order"
            className="xl:col-span-5"
          >
            Haldi, Mehndi, Sangeet, the wedding and the reception will appear here, each
            with its time and place.
          </Panel>
          <Panel
            title="Tasks"
            icon="tasks"
            heading="What needs doing next"
            className="max-md:order-first xl:col-span-7"
          >
            You&apos;ll see who is doing what, what is due soon and what is overdue.
          </Panel>
          <Panel
            title="Replies by event"
            icon="invitations"
            heading="Who is coming to what"
            className="xl:col-span-12"
          >
            Once you can invite families, their replies will be counted here for each
            event.
          </Panel>
        </div>
      </main>
    </TeamShell>
  );
}

const summaryClass =
  "flex flex-col justify-between gap-1 rounded-xl p-5 md:min-h-37 md:p-6";

function CountdownCard({
  wedding: { weddingDate, timeZone },
  editPage,
}: {
  wedding: Wedding;
  editPage: string;
}) {
  const [title, line] = weddingDate
    ? describeCountdown(countdown(weddingDate, timeZone))
    : ["No date yet"];
  return (
    <div className={`bg-main text-card relative overflow-hidden ${summaryClass}`}>
      <Arch className="border-mint/40 absolute -right-4 -bottom-6 h-36 w-28 border" />
      <Arch className="border-gold/20 absolute right-0 -bottom-8 h-28 w-20 border" />
      <p className="relative font-serif text-[28px] leading-9">{title}</p>
      {line ? (
        <p className="text-mint-light relative text-sm">{line}</p>
      ) : (
        <Link
          href={editPage}
          prefetch={false}
          className="text-gold-light focus-visible:outline-gold-light relative self-start py-1 text-sm font-semibold underline underline-offset-4"
        >
          Add your date to start the countdown
        </Link>
      )}
    </div>
  );
}

function describeCountdown(daysToGo: string | null): [title: string, line: string] {
  if (!daysToGo) return ["Congratulations", "The wedding day has passed"];
  return [daysToGo, daysToGo.endsWith("to go") ? "Until the wedding day" : "Enjoy it"];
}

function SummaryCard({ title }: { title: string }) {
  return (
    <div className={`${cardClass} ${summaryClass}`}>
      <p className="text-heading font-serif text-2xl leading-8">{title}</p>
      <p className="text-bronze text-sm">Opening soon</p>
    </div>
  );
}

function Panel({
  title,
  icon,
  heading,
  className,
  children,
}: {
  title: string;
  icon: IconName;
  heading: string;
  className: string;
  children: string;
}) {
  return (
    <section className={`${cardClass} p-5 md:p-8 ${className}`}>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-heading text-xl font-semibold">{title}</h2>
        <span className="text-bronze text-sm">Opening soon</span>
      </div>
      <div className="flex flex-col items-center py-8 text-center">
        <span className="border-bronze/40 bg-section text-bronze flex h-20 w-16 items-center justify-center rounded-t-full border">
          <Icon name={icon} className="size-6" />
        </span>
        <h3 className="text-heading mt-5 font-serif text-2xl leading-8 text-balance">
          {heading}
        </h3>
        <p className="text-muted mt-2 max-w-md text-sm leading-[22px] text-balance">
          {children}
        </p>
      </div>
    </section>
  );
}
