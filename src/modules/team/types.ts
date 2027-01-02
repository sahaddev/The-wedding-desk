import type { Role } from "./memberships";

export const ROLE_NAMES: Record<Role, string> = {
  bride: "Bride",
  groom: "Groom",
  admin: "Admin",
  manager: "Manager",
};

/**
 * `unsent` when the email couldn't be sent, and `expired` once the last link is over 7
 * days old.
 */
export type MemberStatus = "joined" | "invited" | "unsent" | "expired";

/** One row of the Team page. */
export type TeamMember = {
  id: string;
  name: string;
  email: string;
  /** A bride who is also an admin counts as the bride. */
  role: Role;
  status: MemberStatus;
  isYou: boolean;
  /** Only this person can remove a wrong bride or groom. */
  isCreator: boolean;
  canRemove: boolean;
};

/**
 * What became of an invite. It says nothing about whether the email has an account.
 * `unsure` means that Resend didn't answer, so the email may still arrive. `kept` happens
 * only during development: the email is on the page at /dev/emails and nowhere else.
 */
export type Outcome = { email: string; delivery: "sent" | "kept" | "unsure" | "failed" };
