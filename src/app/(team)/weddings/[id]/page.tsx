import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Arch, ButtonLink, cardClass } from "@/app/_home/ui";
import { countdown, formatDay, formatShortDay, todayIn } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { requireUser } from "@/modules/auth/current-user";
import type { WeddingEvent } from "@/modules/events/types";
import type { ExpenseSummary } from "@/modules/expenses/expenses";
import { countReplied, countReplies } from "@/modules/invitations/summary";
import type { Invitation, InvitedEvent } from "@/modules/invitations/types";
import type { TaskSummary } from "@/modules/tasks/tasks";
import { getRemovals } from "@/modules/team/team";
import { getMyWeddings, type Wedding } from "@/modules/weddings/weddings";
import { RemovalNotice } from "../removal-notice";
import { CheckNotices } from "./check-notices";
import { Icon, type IconName } from "./icons";
import { TimeAndVenue } from "./events/event-line";
import {
  loadDashboard,
  loadEvents,
  loadExpenseSummary,
  loadInvitations,
  loadTaskSummary,
  loadUpcomingEvents,
  loadVendorCount,
} from "./load-wedding";
import { NextTasks } from "./tasks/next-tasks";
import { TeamShell } from "./team-shell";

export const metadata: Metadata = {
  title: "Dashboard | The Wedding Desk",
  robots: { index: false },
};

export default async function DashboardPage({
  params,
  searchParams,
}: PageProps<"/weddings/[id]">) {
  const user = await requireUser();
  const dashboard = await loadDashboard(params);
  const [weddings, events, tasks, vendors, families, spent, removals, { check }] =
    await Promise.all([
      getMyWeddings(user.id),
      loadUpcomingEvents(params),
      loadTaskSummary(params),
      loadVendorCount(params),
      loadInvitations(params),
      // Never even read for managers.
      dashboard.seesExpenses ? loadExpenseSummary(params) : null,
      getRemovals(user.id),
      searchParams,
    ]);
  const allEvents = check ? await loadEvents(params) : [];
  const { id, brideName, groomName, weddingDate, city, timeZone } = dashboard.wedding;
  const tasksPage = `/weddings/${id}/tasks`;
  const invitationsPage = `/weddings/${id}/invitations`;
  const editPage = `/weddings/${id}/edit`;
  return (
    <TeamShell dashboard={dashboard} weddings={weddings} userName={user.name}>
      <main className="mx-auto max-w-280 px-4 pt-3 pb-12 md:px-8 lg:py-10">
        <RemovalNotice removals={removals} />
        <CheckNotices check={check} wedding={dashboard.wedding} events={allEvents} />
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
          className={`mt-6 grid gap-3 md:gap-6 lg:mt-8 md:grid-cols-2 ${spent ? "xl:grid-cols-3" : "xl:grid-cols-4"}`}
        >
          <CountdownCard
            wedding={dashboard.wedding}
            editPage={editPage}
            className={spent ? "md:col-span-2" : ""}
          />
          {spent && <SpentCard spent={spent} href={`/weddings/${id}/expenses`} />}
          <FamiliesCard {...families} href={invitationsPage} />
          <VendorsCard count={vendors} href={`/weddings/${id}/vendors`} />
          <TasksCard tasks={tasks} tasksPage={tasksPage} />
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-12">
          <UpcomingEvents {...events} eventsPage={`/weddings/${id}/events`} />
          <TasksPanel
            weddingId={id}
            tasks={tasks}
            tasksPage={tasksPage}
            today={todayIn(timeZone)}
          />
          <RepliesPanel {...families} href={invitationsPage} />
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
  className,
}: {
  wedding: Wedding;
  editPage: string;
  className: string;
}) {
  const [title, line] = weddingDate
    ? describeCountdown(countdown(weddingDate, timeZone))
    : ["No date yet"];
  return (
    <div
      className={`bg-main text-card relative overflow-hidden ${summaryClass} ${className}`}
    >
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

function SpentCard({
  spent: { totalPaise, payments },
  href,
}: {
  spent: ExpenseSummary;
  href: string;
}) {
  const total = formatPaise(totalPaise);
  return (
    <FigureCard title="Total spent" href={href} empty={payments === 0 && "Add a payment"}>
      <span
        className={total.length > 10 ? "text-2xl leading-8" : "text-[32px] leading-10"}
      >
        {total}
      </span>
    </FigureCard>
  );
}

type Families = { invitations: Invitation[]; events: InvitedEvent[] };

function FamiliesCard({ invitations, events, href }: Families & { href: string }) {
  const { replied, partly } = countReplied(invitations, events);
  return (
    <FigureCard
      title="Families invited"
      href={href}
      empty={invitations.length === 0 && "Invite your first family"}
    >
      <span className="flex items-end justify-between gap-3">
        <span className="text-[32px] leading-10">{invitations.length}</span>
        <span className="text-bronze mb-1 font-sans text-sm">
          {replied === 0
            ? partly === 0
              ? "No replies yet"
              : `${partly} replied to some`
            : `${replied} ${replied === 1 ? "has" : "have"} replied`}
        </span>
      </span>
    </FigureCard>
  );
}

/** Who is coming to what. Events that nobody is invited to are left out. */
function RepliesPanel({ invitations, events, href }: Families & { href: string }) {
  const invited = events
    .map((event) => ({ ...event, ...countReplies(event.id, invitations) }))
    .filter((event) => event.invited > 0);
  if (invited.length === 0) {
    return (
      <Panel
        title="Replies by event"
        icon="invitations"
        heading="Who is coming to what"
        className="xl:col-span-12"
        link={{ href, label: "Invite families" }}
      >
        Give each family a private link. Their replies are counted here for each event.
      </Panel>
    );
  }
  return (
    <section className={`${cardClass} p-5 md:p-8 xl:col-span-12`}>
      <PanelHeading title="Replies by event" href={href} />
      <ul className="divide-line/60 mt-3 divide-y">
        {invited.map(({ id, name, isClosed, people, missing, invited: families }) => (
          <li
            key={id}
            className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4"
          >
            <span className="text-heading min-w-0 text-lg leading-7 font-semibold wrap-anywhere md:flex-1">
              {name}
            </span>
            <span className="text-body md:w-40">
              {people === 1 ? "1 person" : `${people} people`} coming
            </span>
            <span className="text-muted text-[15px] max-md:w-full md:w-52 md:text-right">
              {missing === 0
                ? "Everyone replied"
                : isClosed
                  ? `${missing} of ${families} didn’t reply`
                  : `${families - missing} of ${families} replied`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function VendorsCard({ count, href }: { count: number; href: string }) {
  return (
    <FigureCard title="Vendors" href={href} empty={count === 0 && "Save your first one"}>
      <span className="text-[32px] leading-10">{count} saved</span>
    </FigureCard>
  );
}

function FigureCard({
  title,
  href,
  empty,
  children,
}: {
  title: string;
  href: string;
  /** What to say instead of the figure, when there is nothing yet. */
  empty: string | false;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className={`${cardClass} ${summaryClass} hover:border-heading transition-colors`}
    >
      <p className="text-heading font-serif text-2xl leading-8">{title}</p>
      {empty ? (
        <p className="text-bronze text-sm">{empty}</p>
      ) : (
        <p className="text-heading font-serif wrap-anywhere">{children}</p>
      )}
    </Link>
  );
}

function TasksCard({ tasks, tasksPage }: { tasks: TaskSummary; tasksPage: string }) {
  const { left, overdue, hasTasks } = tasks;
  return (
    <Link
      href={tasksPage}
      prefetch={false}
      className={`${cardClass} ${summaryClass} hover:border-heading transition-colors`}
    >
      <p className="text-heading font-serif text-2xl leading-8">Tasks to finish</p>
      {hasTasks ? (
        <p className="flex items-end justify-between gap-3">
          <span className="text-heading font-serif text-[40px] leading-11">{left}</span>
          {overdue > 0 && (
            <span className="bg-error-light/70 text-error-deep mb-1 rounded-full px-3 text-sm leading-6 font-medium">
              {overdue} overdue
            </span>
          )}
          {left === 0 && <span className="text-bronze mb-1 text-sm">All done</span>}
        </p>
      ) : (
        <p className="text-bronze text-sm">Start your list</p>
      )}
    </Link>
  );
}

function TasksPanel({
  weddingId,
  tasks: { next, hasTasks },
  tasksPage,
  today,
}: {
  weddingId: string;
  tasks: TaskSummary;
  tasksPage: string;
  today: string;
}) {
  const place = "max-md:order-first xl:col-span-7";
  if (next.length === 0) {
    return (
      <Panel
        title="Tasks"
        icon="tasks"
        heading={hasTasks ? "Every task is done" : "What needs doing next"}
        className={place}
        link={{ href: tasksPage, label: hasTasks ? "See all" : "Start your list" }}
      >
        {hasTasks
          ? "Add another whenever something comes up."
          : "Begin with the usual wedding tasks, or add your own."}
      </Panel>
    );
  }
  return (
    <section className={`${cardClass} p-5 md:p-8 ${place}`}>
      <PanelHeading title="Tasks" href={tasksPage} />
      <NextTasks weddingId={weddingId} tasks={next} today={today} />
    </section>
  );
}

function PanelHeading({ title, href }: { title: string; href: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 className="text-heading text-xl font-semibold">{title}</h2>
      <Link
        href={href}
        prefetch={false}
        className="text-main hover:text-heading -my-2 -mr-1 flex items-center gap-1 px-1 py-2 text-[15px] font-semibold"
      >
        See all
        <Icon name="next" className="size-4" />
      </Link>
    </div>
  );
}

function UpcomingEvents({
  upcoming,
  hasEvents,
  eventsPage,
}: {
  upcoming: WeddingEvent[];
  hasEvents: boolean;
  eventsPage: string;
}) {
  if (upcoming.length === 0) {
    return (
      <Panel
        title="Upcoming events"
        icon="events"
        heading={hasEvents ? "Every celebration is over" : "Every celebration, in order"}
        className="xl:col-span-5"
        link={{ href: eventsPage, label: hasEvents ? "See all" : "Add an event" }}
      >
        {hasEvents
          ? "You can still look back at each one."
          : "Add Haldi, Mehndi, Sangeet, the wedding and the reception, or your own."}
      </Panel>
    );
  }
  return (
    <section className={`${cardClass} p-5 md:p-8 xl:col-span-5`}>
      <PanelHeading title="Upcoming events" href={eventsPage} />
      <ul className="divide-line/60 mt-3 divide-y">
        {upcoming.map((event) => (
          <li key={event.id}>
            <Link
              href={`${eventsPage}/${event.id}`}
              prefetch={false}
              className="group flex items-center gap-4 py-4"
            >
              <DayArch event={event} />
              <div className="min-w-0">
                <h3 className="text-heading text-lg leading-7 font-semibold wrap-anywhere group-hover:underline">
                  {event.name}
                </h3>
                <TimeAndVenue event={event} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DayArch({ event: { day, type } }: { event: WeddingEvent }) {
  const [month, date] = day ? formatShortDay(day) : ["Day", "?"];
  return (
    <span
      className={`flex h-16 w-14 shrink-0 flex-col items-center justify-end rounded-t-full border pb-1.5 ${type === "wedding" ? "border-gold bg-gold-light/60" : "border-line bg-section"}`}
    >
      <span className="text-bronze text-xs leading-4 font-medium">{month}</span>
      <span className="text-heading font-serif text-xl leading-6">{date}</span>
    </span>
  );
}

function Panel({
  title,
  icon,
  heading,
  className,
  link,
  children,
}: {
  title: string;
  icon: IconName;
  heading: string;
  className: string;
  link: { href: string; label: string };
  children: string;
}) {
  return (
    <section className={`${cardClass} p-5 md:p-8 ${className}`}>
      <h2 className="text-heading text-xl font-semibold">{title}</h2>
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
        <div className="mt-5">
          <ButtonLink href={link.href} look="compact">
            {link.label}
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
