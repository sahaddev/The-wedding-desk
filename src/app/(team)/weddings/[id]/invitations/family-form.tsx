"use client";

import { useRef, useState } from "react";
import { Field } from "@/app/(auth)/form-parts";
import { EMAIL_HELP, isEmail } from "@/lib/email-address";
import { checkPhone, readPhone } from "@/lib/phone";
import type { Result } from "@/lib/result";
import type {
  Invitation,
  InvitationDetails,
  InvitedEvent,
} from "@/modules/invitations/types";
import { findMistakes, readField } from "../../answers";
import { newId } from "../../new-id";
import { RecordPanel } from "../record-panel";
import {
  createInvitationAction,
  getLatestInvitationAction,
  updateInvitationAction,
} from "./actions";
import { EventChoices, joinIds, readChosen, splitIds } from "./event-choices";

const LABELS = {
  familyName: "Family name",
  phone: "Phone number",
  email: "Email",
  eventIds: "Events",
};

type Answers = Record<keyof typeof LABELS, string>;

const EMPTY: Answers = { familyName: "", phone: "", email: "", eventIds: "" };

const toAnswers = ({
  familyName,
  phone,
  email,
  eventIds,
}: InvitationDetails): Answers => ({
  familyName,
  phone,
  email: email ?? "",
  eventIds: joinIds(eventIds),
});

const toDetails = ({ email, eventIds, ...rest }: Answers): InvitationDetails => ({
  ...rest,
  email: email || null,
  eventIds: splitIds(eventIds),
});

const read = (form: HTMLFormElement): Answers => {
  const phone = readField(form, "phone");
  return {
    familyName: readField(form, "familyName"),
    // Other spaces in the same number are no edit.
    phone: readPhone(phone) ?? phone,
    email: readField(form, "email").toLowerCase(), // as the server saves it
    eventIds: readChosen(form),
  };
};

function check(form: HTMLFormElement, answers: Answers) {
  const wrong = findMistakes(form, answers, ["familyName", "phone"]) ?? {};
  const phone = checkPhone(answers.phone);
  if (!wrong.phone && "problem" in phone) wrong.phone = phone.problem;
  if (answers.email && !isEmail(answers.email)) wrong.email = EMAIL_HELP;
  if (!answers.eventIds) wrong.eventIds = "Choose at least one event";
  return Object.keys(wrong).length > 0 ? wrong : null;
}

/** Adds a family, or edits the `saved` one. */
export function FamilyForm({
  weddingId,
  saved,
  events,
  page,
  onClose,
  onDone,
}: {
  weddingId: string;
  saved?: Invitation;
  events: InvitedEvent[];
  page: string;
  onClose: () => void;
  /** With the new family, after one is added. */
  onDone: (message: string, added: Invitation | null) => void;
}) {
  const [invitationId] = useState(newId);
  const [first] = useState<Answers>(() => (saved ? toAnswers(saved) : EMPTY));
  const added = useRef<Invitation>(null);
  // The replies that the warning names. They stay as they are when a newer one is known
  // elsewhere on the page, so the server refuses to delete one that wasn't shown here.
  const [shownReplies, setShownReplies] = useState(saved?.replies ?? []);
  return (
    <RecordPanel
      subject="family"
      labels={LABELS}
      first={first}
      read={read}
      check={check}
      add={async (answers) => {
        const input = { ...toDetails(answers), invitationId };
        const result = await createInvitationAction(weddingId, input);
        if (result.ok) added.current = result.data;
        return result;
      }}
      saved={
        saved && {
          save: async (answers, opened) => {
            const result = await updateInvitationAction(weddingId, saved.id, {
              ...toDetails(answers),
              opened: toDetails(opened),
              seenReplies: shownReplies.map(({ eventId, status, headcount }) => ({
                eventId,
                status,
                headcount,
              })),
            });
            if (!result.ok && result.error.fields?.eventIds) {
              const latest = await getLatestInvitationAction(weddingId, saved.id);
              if (latest.ok) setShownReplies(latest.data.replies);
            }
            return result;
          },
          readLatest: async (): Promise<Result<Answers>> => {
            const latest = await getLatestInvitationAction(weddingId, saved.id);
            return latest.ok ? { ok: true, data: toAnswers(latest.data) } : latest;
          },
        }
      }
      spell={(name, value) =>
        name === "eventIds"
          ? events
              .filter(({ id }) => splitIds(value).includes(id))
              .map((event) => event.name)
              .join(", ")
          : value
      }
      page={page}
      onClose={onClose}
      onDone={(message) => onDone(message, added.current)}
    >
      {(field, pick) => (
        <>
          <Field
            {...field("familyName")}
            type="text"
            placeholder="Such as: Nair family"
            autoComplete="off"
            required
          />
          <Field
            {...field("phone")}
            type="tel"
            placeholder="98765 43210"
            autoComplete="off"
            required
          />
          <Field
            {...field("email")}
            type="email"
            optional
            placeholder="nair@example.com"
            autoComplete="off"
            help="Used for the invitation and a reminder 2 days before each event."
          />
          <EventChoices
            {...field("eventIds")}
            events={events}
            replies={shownReplies}
            eventsPage={page.replace(/invitations$/, "events")}
            onPick={(eventIds) => pick("eventIds", eventIds)}
          />
        </>
      )}
    </RecordPanel>
  );
}
