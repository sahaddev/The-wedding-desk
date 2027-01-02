import type { FamilyAlbum } from "@/modules/photos/types";
import type { WebsiteContent } from "@/modules/weddings/website-types";

/** The most people one reply can hold. It only stops mistakes, such as a phone number. */
export const MAX_PEOPLE = 500;

export type ReplyStatus = "coming" | "not_coming";

/** A family's answer about one event. */
export type Reply = {
  eventId: string;
  status: ReplyStatus;
  /** 0 when they aren't coming. */
  headcount: number;
  /** The day where the wedding is, like `2027-01-10`. */
  repliedOn: string;
};

/** What the family form asks. */
export type InvitationDetails = {
  familyName: string;
  phone: string;
  email: string | null;
  eventIds: string[];
};

/** How a family's invitation email stands, for the address that is saved now. */
export type EmailStatus = {
  state: "no_address" | "not_sent" | "sending" | "sent" | "failed" | "unsure";
  /** The day it was sent, where the wedding is. */
  sentOn: string | null;
  /** False when another try could bring the family a second email. Only for `unsure`. */
  isRetrySafe: boolean;
  /** Goes back to the server with a send, which refuses if someone else was faster. */
  version: string;
};

export type Reminder = { eventId: string; text: string };

/** What became of one invitation email. `unsure`: nobody knows if it went out. */
export type SendOutcome = "sent" | "failed" | "unsure" | "limit" | "month_limit";

/** A reply that the team was shown before it took an event away. */
export type SeenReply = Pick<Reply, "eventId" | "status" | "headcount">;

/** One family's invitation, for the team. */
export type Invitation = InvitationDetails & {
  id: string;
  /** Anyone who has this link can see the invitation and reply. */
  link: string;
  replies: Reply[];
  emailStatus: EmailStatus;
  /** One for each event they are invited to. */
  reminders: Reminder[];
};

/** What the Invitations page needs to know about an event. */
export type InvitedEvent = {
  id: string;
  name: string;
  day: string | null;
  /** Families can't reply any more, because it has started. */
  isClosed: boolean;
};

/** An event as an invited family sees it. The team's notes must never be added here. */
export type FamilyEvent = {
  id: string;
  name: string;
  day: string | null;
  startTime: string | null;
  endTime: string | null;
  /** The time zone's letters, for weddings outside India. */
  zone: string | null;
  venue: string | null;
  mapUrl: string | null;
  schedule: { time: string; title: string; isNextDay: boolean }[];
  reply: Pick<Reply, "status" | "headcount"> | null;
  isClosed: boolean;
};

/** Everything a family's page shows. Whatever is here reaches people without an account. */
export type FamilyPage = WebsiteContent & {
  familyName: string;
  city: string;
  events: FamilyEvent[];
  /** Approved photos only, and only from the events above. */
  albums: FamilyAlbum[];
};
