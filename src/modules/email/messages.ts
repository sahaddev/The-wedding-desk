import "server-only";
import { getEnv } from "@/lib/env";
import type { Role } from "@/modules/team/memberships";

export type EmailMessage = { to: string; subject: string; html: string; text: string };

/** The couple, as in "Ananya & Kabir". */
export type Couple = { brideName: string; groomName: string };

export const coupleNames = ({ brideName, groomName }: Couple) =>
  `${brideName} & ${groomName}`;

/** As in "You've been added as …". */
export const AS_ROLE: Record<Role, string> = {
  bride: "the bride",
  groom: "the groom",
  admin: "an admin",
  manager: "a manager",
};

type Invite = { to: string; role: Role; inviter: string; couple: Couple };

/** Asks someone to join a wedding's team. */
export function inviteEmail(invite: Invite, token: string): EmailMessage {
  return build(invite.to, {
    ...aboutTeam(invite),
    button: "Join the wedding",
    link: linkTo(`/setup/${token}`),
    small:
      "This link works for 7 days. If you don’t know them, you can ignore this email.",
  });
}

export function resetEmail(to: string, token: string): EmailMessage {
  return build(to, {
    subject: "Choose a new password",
    heading: "Choose a new password",
    line: "Someone asked to reset the password of your account on The Wedding Desk.",
    button: "Choose a password",
    link: linkTo(`/reset/${token}`),
    small:
      "This link works for 1 hour. If this wasn’t you, ignore this email and your password stays the same.",
  });
}

function aboutTeam({ role, inviter, couple }: Invite) {
  const isCouple = role === "bride" || role === "groom";
  const heading = isCouple
    ? "Plan your wedding together"
    : `Help plan ${plain(coupleNames(couple))}’s wedding`;
  return {
    subject: heading,
    heading,
    line: isCouple
      ? `${plain(inviter)} added you as ${AS_ROLE[role]}, so you can plan ${plain(coupleNames(couple))}’s wedding.`
      : `${plain(inviter)} added you as ${AS_ROLE[role]} to help plan their wedding.`,
  };
}

export const linkTo = (path: string) => new URL(path, getEnv().APP_URL).href;

/**
 * Names are typed by people, so one could hold a web address. An invisible character
 * after the punctuation stops mail apps from turning it into a link.
 */
export const plain = (name: string) =>
  name.replace(/\s+/g, " ").replace(/[.:/@](?=\S)/g, "$&\u200C");

export const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

type Content = {
  subject: string;
  heading: string;
  line: string;
  button: string;
  link: string;
  small: string;
};

// Mail apps can't read colors.css, so these repeat its values. A test compares them.
export const EMAIL_COLORS = {
  page: "#f9f9f6",
  section: "#f4f4f1",
  card: "#ffffff",
  line: "#bfc9c3",
  main: "#0e4b3b",
  heading: "#003326",
  body: "#1a1c1b",
  muted: "#404945",
  bronze: "#775a1b",
  gold: "#e8c178",
  placeholder: "#707974",
};

export const SERIF = "'Noto Serif', Georgia, 'Times New Roman', serif";
export const SANS = "'Plus Jakarta Sans', 'Helvetica Neue', Arial, sans-serif";

function build(to: string, content: Content): EmailMessage {
  const { subject, heading, line, button, link, small } = content;
  const c = EMAIL_COLORS;
  return {
    to,
    subject,
    text: `${heading}\n\n${line}\n\n${button}: ${link}\n\n${small}\n\nThe Wedding Desk`,
    // Tables and inline styles, because many mail apps support little else.
    html: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${c.page};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${c.page};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${c.card};border:1px solid ${c.line};border-radius:12px;">
<tr><td align="center" style="padding:40px 24px;font-family:${SANS};color:${c.muted};">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" valign="bottom" style="width:62px;height:38px;border:1px solid ${c.gold};border-bottom:0;border-radius:32px 32px 0 0;color:${c.gold};font-size:20px;line-height:20px;">&bull;</td></tr></table>
<p style="margin:24px 0 0;font-family:${SERIF};font-size:24px;line-height:32px;color:${c.heading};">The Wedding Desk</p>
<h1 style="margin:40px 0 0;max-width:460px;font-family:${SERIF};font-size:32px;line-height:40px;font-weight:400;color:${c.heading};">${escape(heading)}</h1>
<p style="margin:16px 0 0;max-width:400px;font-size:16px;line-height:26px;">${escape(line)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:32px 0 0;"><tr><td align="center" style="background:${c.main};border-radius:8px;">
<a href="${escape(link)}" style="display:inline-block;padding:14px 28px;font-size:15px;line-height:20px;font-weight:600;color:${c.card};text-decoration:none;">${escape(button)}</a>
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:384px;margin:40px 0 0;"><tr><td align="center" style="border-top:1px solid ${c.line};padding:24px 0 0;font-size:14px;line-height:22px;color:${c.placeholder};">${escape(small)}</td></tr></table>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`,
  };
}
