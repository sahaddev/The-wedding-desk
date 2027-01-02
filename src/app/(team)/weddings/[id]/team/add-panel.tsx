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
  FieldError,
  SaveErrorBanner,
  SubmitButton,
  useFocusFirstError,
} from "@/app/(auth)/form-parts";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError } from "@/lib/result";
import type { Role } from "@/modules/team/memberships";
import { type Outcome, ROLE_NAMES } from "@/modules/team/types";
import { findMistakes, readField } from "../../answers";
import { newId } from "../../new-id";
import type { Mistakes } from "../../new/step-fields";
import { send } from "../../send";
import { UnsavedGuard } from "../../unsaved-guard";
import { useStillOpen } from "../use-still-open";
import { Icon } from "../icons";
import { addMemberAction } from "./actions";

const ROLE_LINES: Record<Role, string> = {
  bride: "Full access",
  groom: "Full access",
  admin: "Family who can do everything",
  manager: "Helps plan, but can’t see expenses or change the team",
};

const FIRST_ROLE = "manager";

const read = (form: HTMLFormElement) => ({
  role: readField(form, "role"),
  name: readField(form, "name"),
  email: readField(form, "email"),
});

/** Adds someone to the team. On phones it fills the screen. */
export function AddPanel({
  weddingId,
  teamPage,
  roles,
  onClose,
  onDone,
}: {
  weddingId: string;
  teamPage: string;
  /** Those that can still be given. */
  roles: Role[];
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
  const [requestId] = useState(newId);
  const form = useFocusFirstError(mistakes);
  const panel = useRef<HTMLDialogElement>(null);
  const closeLink = useRef<HTMLAnchorElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const pressed = useRef<EventTarget>(null);

  useEffect(() => {
    if (!panel.current?.open) panel.current?.showModal();
    panel.current?.querySelector<HTMLInputElement>("[name=name]")?.focus();
  }, []);

  useEffect(() => {
    if (banner) message.current?.scrollIntoView({ block: "nearest" });
  }, [banner]);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const answers = read(event.currentTarget);
    const wrong = findMistakes(event.currentTarget, answers, ["name", "email"]);
    setBanner(null);
    setMistakes(wrong);
    if (wrong || !mayStart()) return;
    startTransition(async () => {
      const result = await send(() =>
        addMemberAction(weddingId, { ...answers, requestId }),
      );
      startTransition(() => {
        if (result.ok) onDone(result.data, isStillOpen());
        else if (result.error.fields) setMistakes(result.error.fields);
        else setBanner(result.error);
      });
    });
  }

  /** The guard stops this click first when something is typed, and asks. */
  function close(event: MouseEvent) {
    event.preventDefault();
    if (!pending) onClose();
  }

  return (
    <>
      <dialog
        ref={panel}
        aria-labelledby="panel-title"
        onCancel={(event) => {
          event.preventDefault();
          closeLink.current?.click();
        }}
        // Browsers can close it without a chance to stop them, such as on a second Escape.
        onClose={() => {
          panel.current?.showModal();
          closeLink.current?.click();
        }}
        onPointerDown={({ target }) => (pressed.current = target)}
        onClick={({ target }) => {
          const isBackdrop = target === panel.current && pressed.current === target;
          if (isBackdrop) closeLink.current?.click();
        }}
        className="bg-page md:bg-card md:border-line backdrop:bg-body/35 m-0 ml-auto h-dvh max-h-none w-full max-w-none transition-transform duration-200 ease-out motion-reduce:transition-none md:w-120 md:border-l md:starting:translate-x-full"
      >
        <form
          ref={form}
          onSubmit={submit}
          onChange={({ currentTarget }) => {
            const { role, name, email } = read(currentTarget);
            setHasChanges(role !== FIRST_ROLE || name !== "" || email !== "");
          }}
          noValidate
          className="flex h-full flex-col"
        >
          <div className="md:border-line/60 flex items-start justify-between gap-4 py-3 pr-2 pl-4 md:border-b md:py-5 md:pr-6 md:pl-8 short:py-3">
            <h2
              id="panel-title"
              className="text-heading pt-1.5 font-serif text-[28px] leading-9 text-balance"
            >
              Add someone to your team
            </h2>
            <Link
              ref={closeLink}
              href={teamPage}
              prefetch={false}
              aria-label="Close"
              onClick={close}
              className="text-muted hover:text-heading hover:bg-chip flex size-12 shrink-0 items-center justify-center rounded-lg transition-colors"
            >
              <Icon name="close" className="size-6" />
            </Link>
          </div>

          <div
            inert={pending}
            className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-3 md:px-8 md:py-6 short:space-y-4 short:py-4"
          >
            <fieldset>
              <legend className="text-body mb-2 text-[15px] font-semibold">Role</legend>
              <div className="space-y-3 short:space-y-2">
                {roles.map((role) => (
                  <label
                    key={role}
                    className="group bg-card border-line hover:border-main/50 has-checked:border-main has-checked:bg-section has-checked:ring-main has-focus-visible:outline-main flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-4 py-3 transition-colors has-checked:ring-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 short:py-2.5"
                  >
                    <span>
                      <span className="text-body block leading-6 font-semibold">
                        {ROLE_NAMES[role]}
                      </span>
                      <span className="text-muted block text-[15px] leading-[22px]">
                        {ROLE_LINES[role]}
                      </span>
                    </span>
                    <input
                      type="radio"
                      name="role"
                      value={role}
                      defaultChecked={role === FIRST_ROLE}
                      className="sr-only"
                    />
                    <Icon
                      name="tasks"
                      className="text-main invisible size-6 group-has-checked:visible"
                    />
                  </label>
                ))}
              </div>
              {mistakes?.role && <FieldError id="role-note">{mistakes.role}</FieldError>}
            </fieldset>
            <Field
              name="name"
              type="text"
              label="Name"
              placeholder="Enter their name"
              autoComplete="off"
              required
              error={mistakes?.name}
            />
            <div>
              <Field
                name="email"
                type="email"
                label="Email"
                placeholder="name@example.com"
                autoComplete="off"
                required
                error={mistakes?.email}
              />
              <p className="text-muted mt-3 text-[15px] leading-[22px]">
                We’ll email them a link to join. It works for 7 days.
              </p>
            </div>
            <div ref={message} className="scroll-mb-6">
              {banner && <SaveErrorBanner error={banner} />}
            </div>
          </div>

          <div className="md:border-line/60 flex gap-3 px-4 pt-2 pb-4 max-md:flex-col-reverse md:items-center md:justify-end md:border-t md:px-8 md:py-5 short:py-3">
            <Link
              href={teamPage}
              prefetch={false}
              onClick={close}
              className="border-line text-heading hover:border-heading rounded-lg border px-7 py-3.5 text-center text-[15px] leading-5 font-semibold transition-colors short:py-2.5"
            >
              Cancel
            </Link>
            <div>
              <SubmitButton pending={pending}>
                {pending ? "Sending…" : "Send invite"}
              </SubmitButton>
            </div>
          </div>
        </form>
      </dialog>
      <UnsavedGuard when={hasChanges} />
    </>
  );
}
