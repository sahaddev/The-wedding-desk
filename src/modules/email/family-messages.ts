import "server-only";
import { formatClockTime, formatDayWithWeekday } from "@/lib/dates";
import {
  type Couple,
  coupleNames,
  EMAIL_COLORS as c,
  type EmailMessage,
  escape,
  linkTo,
  plain,
  SANS,
  SERIF,
} from "./messages";

/** What a family's email may say about an event. The team's notes must never be added. */
export type EmailEvent = {
  name: string;
  day: string | null;
  startTime: string | null;
  /** The time zone's letters, for weddings outside India. */
  zone: string | null;
  venue: string | null;
  mapUrl: string | null;
};

type Family = {
  to: string;
  familyName: string;
  couple: Couple;
  /** Opens their own page. Never log it. */
  token: string;
};

const PRIVATE = "This link is only for your family. Please don’t forward it.";

/** Like `Friday 12 February 2027, 6:30 PM`. */
function spellWhen({ day, startTime, zone }: EmailEvent): string {
  if (!day) return "Date to be decided";
  const time = startTime
    ? [formatClockTime(startTime), zone].filter(Boolean).join(" ")
    : "time to be decided";
  return `${formatDayWithWeekday(day).replace(",", "")}, ${time}`;
}

/** Keeps `6:30 PM` on one line. */
const whenHtml = (event: EmailEvent) =>
  escape(spellWhen(event)).replace(/ (AM|PM)\b/, "&nbsp;$1");

const spellVenue = ({ venue }: EmailEvent) =>
  venue ? plain(venue) : "Venue to be decided";

/** Asks a family to open its invitation. `canReply` is false once every event has started. */
export function invitationEmail(
  family: Family,
  events: EmailEvent[],
  canReply: boolean,
): EmailMessage {
  const names = plain(coupleNames(family.couple));
  const cards = events.map(
    (
      event,
    ) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border:1px solid ${c.line};border-radius:8px;border-collapse:separate;"><tr><td align="left" style="padding:20px 24px;font-size:16px;line-height:24px;color:${c.muted};">
<p style="margin:0;font-family:${SERIF};font-size:22px;line-height:30px;color:${c.heading};">${escape(plain(event.name))}</p>
<p style="margin:4px 0 0;">${whenHtml(event)}</p>
<p style="margin:2px 0 0;color:${c.body};">${escape(spellVenue(event))}</p>
</td></tr></table>`,
  );
  return build(family, {
    subject: `${names} invite you to their wedding`,
    arch: escape(initials(family.couple)),
    heading: `${names} invite you to celebrate their wedding`,
    body: {
      html: cards.join("\n"),
      text: events
        .map((event) =>
          [plain(event.name), spellWhen(event), spellVenue(event)].join("\n"),
        )
        .join("\n\n"),
    },
    button: canReply ? "See your invitation and reply" : "See your invitation",
  });
}

type Reply = { status: "coming" | "not_coming"; headcount: number } | null;

const spellReply = (reply: Reply): string => {
  if (!reply) return "You haven’t replied yet";
  if (reply.status === "not_coming") return "You said: not coming";
  return `You said: ${reply.headcount === 1 ? "1 person" : `${reply.headcount} people`} coming`;
};

/** Goes out 2 days before one event, whatever the family replied. */
export function reminderEmail(
  family: Family,
  event: EmailEvent,
  reply: Reply,
): EmailMessage {
  const name = plain(event.name);
  const heading = `${name} is in 2 days`;
  const map = event.mapUrl
    ? `<p style="margin:8px 0 0;"><a href="${escape(event.mapUrl)}" style="color:${c.main};font-weight:600;text-decoration:underline;">Open map</a></p>`
    : "";
  return build(family, {
    subject: `${heading}: ${plain(coupleNames(family.couple))}’s wedding`,
    arch: escape(initials(family.couple)),
    heading,
    body: {
      html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;background:${c.section};border:1px solid ${c.line};border-radius:8px;border-collapse:separate;"><tr><td align="left" style="padding:20px 24px;font-size:16px;line-height:24px;color:${c.body};">
<p style="margin:0;font-size:18px;line-height:26px;font-weight:600;">${whenHtml(event)}</p>
<p style="margin:8px 0 0;">${escape(spellVenue(event))}</p>${map}
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;background:${c.page};border:1px solid ${c.line};border-radius:8px;border-collapse:separate;"><tr><td align="center" style="padding:14px 24px;font-size:16px;line-height:24px;font-weight:600;color:${reply ? c.heading : c.bronze};">${escape(spellReply(reply))}</td></tr></table>`,
      text: [
        spellWhen(event),
        spellVenue(event),
        event.mapUrl && `Map: ${event.mapUrl}`,
        "",
        spellReply(reply),
      ]
        .filter((line) => line !== null)
        .join("\n"),
    },
    button: reply ? "See details or change your reply" : "Reply now",
  });
}

const initials = ({ brideName, groomName }: Couple) =>
  [brideName, groomName]
    .map((name) => ([...name.trim()][0] ?? "").toUpperCase())
    .join(" & ");

type Content = {
  subject: string;
  /** What stands in the arch, as HTML. */
  arch: string;
  heading: string;
  body: { html: string; text: string };
  button: string;
};

function build(family: Family, content: Content): EmailMessage {
  const { subject, arch, heading, body, button } = content;
  const greeting = `Dear ${plain(family.familyName)},`;
  const link = linkTo(`/i/${family.token}`);
  const footer = `Sent by ${plain(coupleNames(family.couple))}’s family with The Wedding Desk`;
  return {
    to: family.to,
    subject,
    text: `${greeting}\n\n${heading}\n\n${body.text}\n\n${button}: ${link}\n\n${PRIVATE}\n\n${footer}`,
    // Tables and inline styles, because many mail apps support little else. No pictures,
    // because most apps hide them at first.
    html: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${c.page};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${c.page};">
<tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${c.card};border:1px solid ${c.line};border-radius:12px;border-collapse:separate;overflow:hidden;">
<tr><td align="center" style="padding:40px 24px 32px;font-family:${SANS};color:${c.muted};">
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;"><tr><td align="center" valign="middle" style="width:88px;height:112px;background:${c.section};border:1px solid ${c.gold};border-radius:46px 46px 0 0;font-family:${SERIF};font-size:22px;line-height:28px;color:${c.heading};">${arch}</td></tr></table>
<p style="margin:28px 0 0;font-size:16px;line-height:24px;color:${c.bronze};">${escape(greeting)}</p>
<h1 style="margin:8px 0 28px;max-width:480px;font-family:${SERIF};font-size:30px;line-height:38px;font-weight:400;color:${c.heading};">${escape(heading)}</h1>
${body.html}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0 0;"><tr><td align="center" style="background:${c.main};border-radius:8px;">
<a href="${escape(link)}" style="display:inline-block;padding:16px 32px;font-size:16px;line-height:22px;font-weight:600;color:${c.card};text-decoration:none;">${escape(button)}</a>
</td></tr></table>
<p style="margin:20px 0 0;font-size:14px;line-height:22px;">${escape(PRIVATE)}</p>
</td></tr>
<tr><td align="center" style="padding:20px 24px;background:${c.section};border-top:1px solid ${c.line};font-family:${SANS};font-size:14px;line-height:22px;color:${c.muted};">${escape(footer)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`,
  };
}
