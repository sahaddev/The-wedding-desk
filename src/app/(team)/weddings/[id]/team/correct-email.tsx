"use client";

import Link from "next/link";
import {
  type MouseEvent,
  type SubmitEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  Field,
  SaveErrorBanner,
  SubmitButton,
  useFocusFirstError,
} from "@/app/(auth)/form-parts";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError } from "@/lib/result";
import type { Outcome, TeamMember } from "@/modules/team/types";
import { findMistakes, readField } from "../../answers";
import type { Mistakes } from "../../new/step-fields";
import { send } from "../../send";
import { UnsavedGuard } from "../../unsaved-guard";
import { useStillOpen } from "../use-still-open";
import { correctCoupleEmailAction } from "./actions";

/** Fixes the bride's or groom's email before they have joined. */
export function CorrectEmail({
  weddingId,
  teamPage,
  member,
  onClose,
  onDone,
}: {
  weddingId: string;
  teamPage: string;
  member: TeamMember;
  onClose: () => void;
  /** Also after the person has left, and then `isOpen` is false. */
  onDone: (outcome: Outcome, isOpen: boolean) => void;
}) {
  const [hasChanges, setHasChanges] = useState(false);
  const [mistakes, setMistakes] = useState<Mistakes | null>(null);
  const [banner, setBanner] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const isStillOpen = useStillOpen();
  const form = useFocusFirstError(mistakes);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (dialog.current?.open) return;
    dialog.current?.showModal();
    dialog.current?.querySelector<HTMLInputElement>("[name=email]")?.select();
  }, []);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = readField(event.currentTarget, "email");
    const wrong = findMistakes(event.currentTarget, { email }, ["email"]);
    setBanner(null);
    setMistakes(wrong);
    if (wrong || !mayStart()) return;
    startTransition(async () => {
      const result = await send(() =>
        correctCoupleEmailAction(weddingId, member.id, { email, opened: member.email }),
      );
      startTransition(() => {
        if (result.ok) onDone(result.data, isStillOpen());
        else if (result.error.fields) setMistakes(result.error.fields);
        else setBanner(result.error);
      });
    });
  }

  /** The guard stops this click first when the email was changed, and asks. */
  function close(event: MouseEvent) {
    event.preventDefault();
    if (!pending) onClose();
  }

  return (
    <>
      <dialog
        ref={dialog}
        aria-labelledby="correct-title"
        onCancel={(event) => {
          event.preventDefault();
          cancel.current?.click();
        }}
        onClose={() => {
          dialog.current?.showModal();
          cancel.current?.click();
        }}
        className="bg-card shadow-soft backdrop:bg-body/40 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl p-6 md:p-8"
      >
        <h2
          id="correct-title"
          className="text-heading font-serif text-2xl leading-8 text-balance wrap-anywhere"
        >
          Correct {member.name}’s email
        </h2>
        <p className="text-muted mt-2 mb-6">
          We’ll send the invite to the new address. The link in the old one will stop
          working.
        </p>
        {banner && <SaveErrorBanner error={banner} />}
        <form
          ref={form}
          onSubmit={submit}
          onChange={({ currentTarget }) =>
            setHasChanges(readField(currentTarget, "email") !== member.email)
          }
          noValidate
        >
          <Field
            name="email"
            type="email"
            label="Email"
            initial={member.email}
            autoComplete="off"
            required
            error={mistakes?.email}
          />
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Link
              ref={cancel}
              href={teamPage}
              prefetch={false}
              onClick={close}
              className="border-line text-heading hover:border-heading rounded-lg border px-7 py-3.5 text-center text-[15px] leading-5 font-semibold transition-colors short:py-2.5"
            >
              Cancel
            </Link>
            <div>
              <SubmitButton pending={pending}>
                {pending ? "Sending…" : "Save and send"}
              </SubmitButton>
            </div>
          </div>
        </form>
      </dialog>
      <UnsavedGuard when={hasChanges} />
    </>
  );
}
