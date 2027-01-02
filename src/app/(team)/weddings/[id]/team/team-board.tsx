"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type MouseEvent, useEffect, useRef, useState, useTransition } from "react";
import { SaveErrorBanner } from "@/app/(auth)/form-parts";
import { cardClass } from "@/app/_home/ui";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError } from "@/lib/result";
import type { Role } from "@/modules/team/memberships";
import {
  type MemberStatus,
  type Outcome,
  ROLE_NAMES,
  type TeamMember,
} from "@/modules/team/types";
import { QuestionDialog } from "../../question-dialog";
import { send } from "../../send";
import { Icon } from "../icons";
import { LeaveQuestion } from "../leave-wedding";
import { removeMemberAction, resendInviteAction } from "./actions";
import { AddPanel } from "./add-panel";
import { CorrectEmail } from "./correct-email";

const GROUPS: { title: string; roles: Role[] }[] = [
  { title: "The couple", roles: ["bride", "groom"] },
  { title: "Admins", roles: ["admin"] },
  { title: "Managers", roles: ["manager"] },
];

type News = { text: string; isGood: boolean };

/** The Team page: who is in the team, and the panels that change it. */
export function TeamBoard({
  weddingId,
  team,
}: {
  weddingId: string;
  team: TeamMember[];
}) {
  const [news, setNews] = useState<News | null>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const teamPage = `/weddings/${weddingId}/team`;
  const panel = usePanel(teamPage);

  // The person stays as they were when the dialog opened, even if the list changes.
  const [correcting, setCorrecting] = useState<TeamMember | null>(null);
  if (panel.asked !== (correcting?.id ?? null)) {
    const found = team.find(
      ({ id, role, status }) =>
        id === panel.asked && isCouple(role) && status !== "joined",
    );
    if ((found ?? null) !== correcting) setCorrecting(found ?? null);
  }

  const takenRoles = team.map(({ role }) => role);
  const openRoles = (["bride", "groom", "admin", "manager"] as const).filter(
    (role) => !isCouple(role) || !takenRoles.includes(role),
  );

  function finish(outcome: Outcome, isOpen: boolean) {
    setError(null);
    setNews(describe(outcome));
    // Something else can be open by now, or another page.
    if (isOpen) panel.finish();
  }

  function sendAgain(member: TeamMember) {
    if (!mayStart()) return;
    setError(null);
    setNews(null);
    startTransition(async () => {
      const result = await send(() => resendInviteAction(weddingId, member.id));
      startTransition(() =>
        result.ok ? setNews(describe(result.data)) : setError(result.error),
      );
    });
  }

  const addButton = (
    <Link
      href={`${teamPage}?person=new`}
      prefetch={false}
      onClick={(event) => {
        setNews(null);
        panel.open(event, "new");
      }}
      className="bg-main text-card hover:bg-heading flex items-center justify-center gap-2.5 rounded-xl px-6 py-3.5 text-[15px] leading-5 font-semibold tracking-[0.01em] transition active:scale-[0.98]"
    >
      <Icon name="addPerson" />
      Add person
    </Link>
  );

  return (
    <>
      <div className="flex justify-between gap-4 max-md:flex-col md:items-start md:gap-5">
        <div>
          <h1 className="text-heading font-serif text-[32px] leading-10 lg:text-[44px] lg:leading-[52px]">
            Team
          </h1>
          <p className="text-muted mt-1">The people planning this wedding with you.</p>
        </div>
        <div className="shrink-0">{addButton}</div>
      </div>

      {error && (
        <div className="mt-6 -mb-6">
          <SaveErrorBanner error={error} />
        </div>
      )}

      <div className="mt-8 space-y-8 lg:mt-10 lg:space-y-10">
        {GROUPS.map(({ title, roles }) => {
          const members = roles.flatMap((role) =>
            team.filter((member) => member.role === role),
          );
          if (members.length === 0) return null;
          return (
            <section key={title} aria-label={title}>
              <h2 className="text-heading max-md:font-serif text-2xl leading-8 md:text-lg md:leading-7 md:font-semibold">
                {title}
              </h2>
              <ul className="mt-3 space-y-3">
                {members.map((member) => (
                  <Row
                    key={member.id}
                    member={member}
                    pending={pending}
                    correctHref={`${teamPage}?person=${member.id}`}
                    onSendAgain={() => sendAgain(member)}
                    onCorrect={(event) => {
                      setNews(null);
                      panel.open(event, member.id);
                    }}
                    onRemove={() => {
                      setNews(null);
                      setRemoving(member);
                    }}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {team.length === 1 && (
        <section
          className={`${cardClass} mt-8 flex flex-col items-center px-6 py-12 text-center`}
        >
          <span
            aria-hidden
            className="border-bronze/50 flex h-22 w-16 items-end justify-center rounded-t-full border"
          >
            <span className="border-bronze/30 h-19 w-11 rounded-t-full border border-b-0" />
          </span>
          <h2 className="text-heading mt-6 font-serif text-2xl leading-8">
            Planning is easier together
          </h2>
          <p className="text-muted mt-2 max-w-md text-balance">
            Add your partner or family, and share the events and tasks between you.
          </p>
          <div className="mt-6">{addButton}</div>
        </section>
      )}

      <p className="bg-section border-line/60 text-muted mt-8 flex items-start gap-3 rounded-xl border px-5 py-4 text-[15px] leading-6 lg:mt-10">
        <Icon name="info" className="text-heading mt-0.5 size-5" />
        Admins can do everything. Managers can do everything except see expenses and
        change the team.
      </p>

      <Toast news={news} onClose={() => setNews(null)} />

      {panel.asked === "new" && (
        <AddPanel
          weddingId={weddingId}
          teamPage={teamPage}
          roles={openRoles}
          onClose={panel.close}
          onDone={finish}
        />
      )}
      {correcting && (
        <CorrectEmail
          key={correcting.id}
          weddingId={weddingId}
          teamPage={teamPage}
          member={correcting}
          onClose={panel.close}
          onDone={finish}
        />
      )}
      {removing?.isYou && (
        <LeaveQuestion
          weddingId={weddingId}
          isCreator={removing.isCreator}
          onClose={() => setRemoving(null)}
        />
      )}
      {removing && !removing.isYou && (
        <RemoveQuestion
          key={removing.id}
          weddingId={weddingId}
          member={removing}
          onClose={() => setRemoving(null)}
          onRemoved={() => {
            setRemoving(null);
            setError(null);
            setNews({ text: `${removing.name} was removed`, isGood: true });
          }}
        />
      )}
    </>
  );
}

const isCouple = (role: Role) => role === "bride" || role === "groom";

function describe({ email, delivery }: Outcome): News {
  if (delivery === "sent") return { text: `Invite sent to ${email}`, isGood: true };
  if (delivery === "kept") {
    return {
      text: `The invite was not sent to ${email}. Open /dev/emails to see it.`,
      isGood: false,
    };
  }
  const text =
    delivery === "unsure"
      ? `We’re not sure the email to ${email} went out. If it doesn’t arrive, send it again.`
      : `We couldn’t send the email to ${email}. They’re in the list, so you can send it again later.`;
  return { text, isGood: false };
}

/**
 * The page's address says what is open, so the Back button closes it: `new` for the panel,
 * or the ID of the person whose email is being corrected.
 */
function usePanel(teamPage: string) {
  const asked = useSearchParams().get("person");
  const openedHere = useRef(false);
  const finish = () => {
    openedHere.current = false;
    window.history.replaceState(null, "", teamPage);
  };
  return {
    asked,
    open(event: MouseEvent, what: string) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openedHere.current = true;
      window.history.pushState(null, "", `${teamPage}?person=${what}`);
    },
    /** Closes it without a change. */
    close() {
      if (!openedHere.current) return finish();
      openedHere.current = false;
      window.history.back();
    },
    finish,
  };
}

const STATUS: Record<MemberStatus, { label: string; look: string }> = {
  joined: { label: "Joined", look: "bg-mint-light/50 text-heading" },
  invited: { label: "Invite sent", look: "bg-gold-light/70 text-bronze" },
  unsent: { label: "Invite not sent", look: "bg-error-light/70 text-error-deep" },
  expired: { label: "Invite expired", look: "bg-chip text-muted" },
};

const linkClass =
  "text-[15px] leading-5 max-md:py-3 max-md:underline max-md:decoration-line max-md:underline-offset-4 hover:underline underline-offset-4 disabled:opacity-60 md:py-2";

function Row({
  member,
  pending,
  correctHref,
  onSendAgain,
  onCorrect,
  onRemove,
}: {
  member: TeamMember;
  pending: boolean;
  correctHref: string;
  onSendAgain: () => void;
  onCorrect: (event: MouseEvent) => void;
  onRemove: () => void;
}) {
  const { name, email, role, status, isYou, canRemove } = member;
  const hasJoined = status === "joined";
  const { label, look } = STATUS[status];
  const circle =
    role === "bride" ? "bg-mint-light" : role === "groom" ? "bg-gold-light" : "bg-chip";
  const badge = (
    <span
      className={`flex items-center gap-1.5 rounded-full px-3 text-sm leading-6.5 font-medium whitespace-nowrap ${look}`}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current max-md:hidden" />
      {label}
    </span>
  );
  return (
    <li className={`${cardClass} flex gap-4 p-4 md:items-center md:px-6 md:py-5`}>
      <span
        aria-hidden
        className={`text-heading flex size-11 shrink-0 items-center justify-center rounded-full font-serif text-lg uppercase ${circle}`}
      >
        {initials(name)}
      </span>
      <div className="min-w-0 flex-1 md:flex md:items-center md:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <p className="text-body flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-lg leading-7 font-semibold">
              <span className="min-w-0 wrap-anywhere">{name}</span>
              {isYou && (
                <span className="bg-section border-line text-muted rounded-full border px-2.5 text-sm leading-6 font-medium">
                  You
                </span>
              )}
            </p>
            <span className="shrink-0 md:hidden">{badge}</span>
          </div>
          <p className="text-muted text-[15px] leading-6 wrap-anywhere">{email}</p>
          <p
            className={`text-[15px] leading-6 md:hidden ${isCouple(role) ? "text-bronze" : "text-muted"}`}
          >
            {ROLE_NAMES[role]}
          </p>
        </div>
        <span className="text-muted text-[15px] max-md:hidden">{ROLE_NAMES[role]}</span>
        <span className="max-md:hidden">{badge}</span>
        {(!hasJoined || canRemove) && (
          <div className="max-md:border-line/60 flex flex-wrap items-center gap-x-5 max-md:mt-2 max-md:-mb-2 max-md:border-t md:gap-x-4">
            {!hasJoined && (
              <button
                type="button"
                disabled={pending}
                onClick={onSendAgain}
                aria-label={`Send ${name}’s invite again`}
                className={`text-main font-semibold ${linkClass}`}
              >
                Send again
              </button>
            )}
            {!hasJoined && isCouple(role) && (
              <Link
                href={correctHref}
                prefetch={false}
                onClick={onCorrect}
                aria-label={`Correct ${name}’s email`}
                className={`text-muted ${linkClass}`}
              >
                Correct email
              </Link>
            )}
            {canRemove && (
              <button
                type="button"
                onClick={onRemove}
                aria-label={isYou ? "Leave the team" : `Remove ${name}`}
                className={`text-muted hover:text-error-deep max-md:ml-auto ${linkClass}`}
              >
                {isYou ? "Leave" : "Remove"}
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/** One letter for "Ananya", two for "Meera Sharma". */
function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const picked = words.length > 1 ? [words[0]!, words.at(-1)!] : words;
  return picked.map((word) => [...word][0]).join("");
}

/** A short message at the bottom of the screen. It stays until it is closed. */
function Toast({ news, onClose }: { news: News | null; onClose: () => void }) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-20 flex justify-end lg:right-8 lg:bottom-8"
    >
      {news && (
        <div className="bg-card border-line pointer-events-auto flex w-full items-center gap-3 rounded-xl border py-2.5 pr-2 pl-4 shadow-[0_16px_40px_-8px_rgb(14_75_59/0.2)] md:w-auto md:max-w-120">
          <span
            className={`flex size-8 shrink-0 items-center justify-center rounded-full ${news.isGood ? "bg-mint-light text-heading" : "bg-error-light text-error-deep"}`}
          >
            <Icon name={news.isGood ? "tasks" : "info"} />
          </span>
          <p className="text-body min-w-0 flex-1 text-[15px] leading-6 font-medium wrap-anywhere">
            {news.text}
          </p>
          <button
            type="button"
            aria-label="Close this message"
            onClick={onClose}
            className="text-muted hover:text-heading flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors"
          >
            <Icon name="close" />
          </button>
        </div>
      )}
    </div>
  );
}

function RemoveQuestion({
  weddingId,
  member: { id, name, role, status },
  onClose,
  onRemoved,
}: {
  weddingId: string;
  member: TeamMember;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  function remove() {
    if (!mayStart()) return;
    setError(null);
    startTransition(async () => {
      const result = await send(() => removeMemberAction(weddingId, id));
      startTransition(() => (result.ok ? onRemoved() : setError(result.error)));
    });
  }

  return (
    <QuestionDialog
      ref={dialog}
      title={`Remove ${name}?`}
      stay="Keep"
      goOn={pending ? "Removing…" : "Remove"}
      onGoOn={remove}
      onClose={onClose}
      pending={pending}
      error={error}
    >
      {status !== "joined"
        ? "The link in their invite will stop working."
        : isCouple(role)
          ? `Only do this if the wrong person joined as the ${role}. They’ll lose access straight away, and you can then add the right person.`
          : "They’ll lose access to this wedding straight away."}
    </QuestionDialog>
  );
}
