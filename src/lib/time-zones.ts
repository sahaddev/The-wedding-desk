/** Most weddings are in India. The rest are places where Indian families often marry. */
export const HOME_TIME_ZONE = "Asia/Kolkata";

// The letters are for winter, then for summer where the clocks change. Browsers and
// servers don't agree on them, so they are listed here.
const ZONES = {
  [HOME_TIME_ZONE]: ["India", "IST"],
  "Asia/Kathmandu": ["Nepal", "NPT"],
  "Asia/Colombo": ["Sri Lanka", "SLST"],
  "Indian/Maldives": ["Maldives", "MVT"],
  "Asia/Dubai": ["UAE and Oman", "GST"],
  "Asia/Qatar": ["Qatar, Bahrain and Kuwait", "AST"],
  "Asia/Bangkok": ["Thailand", "ICT"],
  "Asia/Singapore": ["Singapore and Malaysia", "SGT"],
  "Asia/Makassar": ["Bali", "WITA"],
  "Indian/Mauritius": ["Mauritius", "MUT"],
  "Europe/Istanbul": ["Türkiye", "TRT"],
  "Europe/London": ["United Kingdom", "GMT", "BST"],
  "Europe/Rome": ["Italy, France and Spain", "CET", "CEST"],
  "America/New_York": ["US Eastern", "EST", "EDT"],
  "America/Chicago": ["US Central", "CST", "CDT"],
  "America/Denver": ["US Mountain", "MST", "MDT"],
  "America/Los_Angeles": ["US Pacific", "PST", "PDT"],
  "Australia/Sydney": ["Sydney and Melbourne", "AEST", "AEDT"],
  "Pacific/Auckland": ["New Zealand", "NZST", "NZDT"],
} satisfies Record<string, [place: string, letters: string, summerLetters?: string]>;

export type TimeZone = keyof typeof ZONES;

export const TIME_ZONES = Object.keys(ZONES) as [TimeZone, ...TimeZone[]];

/** `IST`, or `BST` for a day when the UK's clocks are on summer time. */
export function zoneLetters(zone: TimeZone, day: string): string {
  const [, letters, summerLetters]: [string, string, string?] = ZONES[zone];
  if (!summerLetters) return letters;
  const year = day.slice(0, 4);
  const winter = Math.min(
    offsetInMinutes(zone, `${year}-01-01`),
    offsetInMinutes(zone, `${year}-07-01`),
  );
  return offsetInMinutes(zone, day) > winter ? summerLetters : letters;
}

/** `India (IST)`, as it is on that day. */
export const namePlace = (zone: TimeZone, day: string) =>
  `${ZONES[zone][0]} (${zoneLetters(zone, day)})`;

/** `India (IST, GMT+5:30)`, as it is on that day. */
export function describeZone(zone: TimeZone, day: string): string {
  return `${ZONES[zone][0]} (${zoneLetters(zone, day)}, ${offset(zone, day)})`;
}

function offset(zone: TimeZone, day: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    timeZoneName: "shortOffset",
  }).formatToParts(new Date(`${day}T12:00:00Z`));
  const name = parts.find(({ type }) => type === "timeZoneName")?.value ?? "GMT";
  return name === "GMT" ? "GMT+0" : name;
}

function offsetInMinutes(zone: TimeZone, day: string): number {
  const [, sign, hours, minutes] = /([+-])(\d+)(?::(\d+))?/.exec(offset(zone, day)) ?? [];
  return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes ?? 0));
}
