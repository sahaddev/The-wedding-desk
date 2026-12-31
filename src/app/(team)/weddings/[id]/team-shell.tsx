import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import logo from "@/app/icon.png";
import { ROLE_NAMES } from "@/modules/team/types";
import type { Dashboard } from "@/modules/weddings/dashboard";
import {
  lacksOwnWedding,
  type MyWedding,
  type Wedding,
} from "@/modules/weddings/weddings";
import { LogOutButton } from "../log-out-button";
import { Icon, type IconName } from "./icons";
import { LeaveButton } from "./leave-wedding";
import { PhoneMenu } from "./phone-menu";

type Section =
  | "dashboard"
  | "events"
  | "tasks"
  | "invitations"
  | "vendors"
  | "expenses"
  | "website"
  | "team";

type MenuProps = {
  dashboard: Dashboard;
  weddings: MyWedding[];
  userName: string;
  /** The menu item to highlight. */
  section?: Section;
  /** True on a page that the menu item leads to, such as editing. */
  isInner?: boolean;
};

/** The side menu around a wedding's team pages. On phones it opens with a button. */
export function TeamShell({ children, ...menu }: MenuProps & { children: ReactNode }) {
  const { brideName, groomName } = menu.dashboard.wedding;
  return (
    <div className="lg:pl-60">
      <aside className="bg-section fixed inset-y-0 left-0 hidden w-60 lg:block">
        <Menu {...menu} />
      </aside>
      <header className="bg-page sticky top-0 z-10 flex items-center justify-between gap-3 px-4 py-2 md:px-8 lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <Image src={logo} alt="The Wedding Desk" className="size-8" priority />
          <span aria-hidden className="bg-line h-4 w-px shrink-0" />
          <span className="text-muted truncate text-sm font-medium">
            {brideName} &amp; {groomName}
          </span>
        </div>
        <PhoneMenu>
          <Menu {...menu} />
        </PhoneMenu>
      </header>
      {children}
    </div>
  );
}

// The same look as the quiet "Log out" below them.
const quietClass =
  "text-muted hover:text-heading px-2 py-3.5 text-left text-[15px] leading-5 font-semibold transition hover:underline lg:-ml-2 lg:py-2.5";

function Menu({
  dashboard,
  weddings,
  userName,
  section = "dashboard",
  isInner = false,
}: MenuProps) {
  const { wedding, role, seesExpenses, seesTeam } = dashboard;
  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto px-4 py-6">
      <Link
        href="/weddings"
        prefetch={false}
        className="flex items-center gap-2.5 self-start px-2"
      >
        <Image src={logo} alt="" className="size-8" priority />
        <span className="text-heading font-semibold">The Wedding Desk</span>
      </Link>

      {weddings.length > 1 && <WeddingSwitcher current={wedding} weddings={weddings} />}

      <nav aria-label="Wedding">
        <ul className="space-y-1">
          <MenuLink
            href={`/weddings/${wedding.id}`}
            icon="dashboard"
            label="Dashboard"
            current={section === "dashboard" && (isInner ? "true" : "page")}
          />
          <MenuLink
            href={`/weddings/${wedding.id}/events`}
            icon="events"
            label="Events"
            current={section === "events" && (isInner ? "true" : "page")}
          />
          <MenuLink
            href={`/weddings/${wedding.id}/tasks`}
            icon="tasks"
            label="Tasks"
            current={section === "tasks" && (isInner ? "true" : "page")}
          />
          <MenuLink
            href={`/weddings/${wedding.id}/invitations`}
            icon="invitations"
            label="Invitations"
            current={section === "invitations" && (isInner ? "true" : "page")}
          />
          <NotOpenYet icon="photos" label="Photos" />
          <MenuLink
            href={`/weddings/${wedding.id}/vendors`}
            icon="vendors"
            label="Vendors"
            current={section === "vendors" && (isInner ? "true" : "page")}
          />
          {seesExpenses && (
            <MenuLink
              href={`/weddings/${wedding.id}/expenses`}
              icon="expenses"
              label="Expenses"
              current={section === "expenses" && (isInner ? "true" : "page")}
            />
          )}
          <MenuLink
            href={`/weddings/${wedding.id}/website`}
            icon="website"
            label="Website"
            current={section === "website" && (isInner ? "true" : "page")}
          />
          {/* A part of the Website page, so it is never the current page itself. */}
          <MenuLink
            href={`/weddings/${wedding.id}/website#live-stream`}
            icon="liveStream"
            label="Live stream"
            current={false}
          />
          {seesTeam && (
            <MenuLink
              href={`/weddings/${wedding.id}/team`}
              icon="team"
              label="Team"
              current={section === "team" && (isInner ? "true" : "page")}
            />
          )}
        </ul>
      </nav>

      <div className="border-line/60 mt-auto border-t pt-4">
        <div className="flex items-center gap-3 px-2">
          <span
            aria-hidden
            className="bg-main text-card flex size-9 shrink-0 items-center justify-center rounded-full font-semibold uppercase"
          >
            {[...userName][0]}
          </span>
          <div className="min-w-0">
            <p className="text-body truncate text-sm font-semibold">{userName}</p>
            <p className="text-muted text-sm">{ROLE_NAMES[role]}</p>
          </div>
        </div>
        <div className="mt-1 flex flex-col items-start lg:pl-2">
          {lacksOwnWedding(weddings) && (
            <Link href="/weddings/new" prefetch={false} className={quietClass}>
              Create your own wedding
            </Link>
          )}
          {role === "manager" && (
            <LeaveButton weddingId={wedding.id} className={quietClass} />
          )}
          <LogOutButton look="quiet" />
        </div>
      </div>
    </div>
  );
}

/** Only for people in more than one wedding's team. */
function WeddingSwitcher({
  current,
  weddings,
}: {
  current: Wedding;
  weddings: Wedding[];
}) {
  const others = weddings.filter(({ id }) => id !== current.id);
  return (
    <details className="bg-card border-line/60 rounded-lg border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="text-heading block truncate text-sm font-semibold">
            {current.brideName} &amp; {current.groomName}
          </span>
          <span className="text-muted block text-sm">Switch wedding</span>
        </span>
        <Icon name="switch" className="text-muted size-5" />
      </summary>
      <ul className="border-line/60 border-t p-1">
        {others.map(({ id, brideName, groomName }) => (
          <li key={id}>
            <Link
              href={`/weddings/${id}`}
              prefetch={false}
              className="text-heading hover:bg-section block rounded-lg px-3 py-3 text-sm wrap-anywhere lg:py-2"
            >
              {brideName} &amp; {groomName}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

function MenuLink({
  href,
  icon,
  label,
  current,
}: {
  href: string;
  icon: IconName;
  label: string;
  current: false | "page" | "true";
}) {
  return (
    <li>
      <Link
        href={href}
        prefetch={false}
        aria-current={current || undefined}
        className={`text-heading flex min-h-12 items-center gap-3 rounded-lg px-3 lg:min-h-10 ${
          current
            ? "bg-card text-[15px] font-semibold"
            : "hover:bg-chip text-sm font-medium transition-colors"
        }`}
      >
        <Icon name={icon} />
        {label}
      </Link>
    </li>
  );
}

/** A page that isn't built yet. It becomes a link when the page is ready. */
function NotOpenYet({ icon, label }: { icon: IconName; label: string }) {
  return (
    <li className="text-placeholder flex min-h-12 items-center gap-3 px-3 text-sm font-medium lg:min-h-10">
      <Icon name={icon} />
      {label}
      <span className="bg-chip text-muted ml-auto rounded-full px-2 py-0.5 text-xs">
        Soon
      </span>
    </li>
  );
}
