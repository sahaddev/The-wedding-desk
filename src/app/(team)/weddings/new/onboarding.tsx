"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type SubmitEvent, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import {
  SaveErrorBanner,
  SubmitButton,
  useFocusFirstError,
} from "@/app/(auth)/form-parts";
import logo from "@/app/icon.png";
import { useOneAtATime } from "@/app/one-at-a-time";
import type { ActionError } from "@/lib/result";
import type { Removal } from "@/modules/team/team";
import { createWeddingAction } from "../actions";
import { findEmpty, readDetails, readField } from "../answers";
import { LogOutButton } from "../log-out-button";
import { newId } from "../new-id";
import { useStillOpen } from "../[id]/use-still-open";
import { RemovalNotice } from "../removal-notice";
import { send } from "../send";
import { StepArt } from "./step-art";
import {
  CoupleFields,
  CreatorField,
  DayAndPlaceFields,
  type Mistakes,
} from "./step-fields";

const STEPS = [
  {
    line: "Let's begin with you.",
    title: "Who are you in this wedding?",
    fields: ["creatorIs"],
  },
  {
    line: "Two names, one celebration.",
    title: "Who's getting married?",
    fields: ["brideName", "groomName"],
  },
  {
    line: "Save the date.",
    title: "When and where?",
    fields: ["weddingDate", "city"],
  },
] as const;

type StepIndex = 0 | 1 | 2;

/**
 * All three steps stay in one form, so going back keeps every answer. This only checks
 * for empty fields. The server checks everything when the wedding is created.
 */
export function Onboarding({
  today,
  hasOtherWedding,
  removals,
}: {
  today: string;
  /** Someone in another family's team can go back there. */
  hasOtherWedding: boolean;
  removals: Removal[];
}) {
  const [step, setStep] = useState<StepIndex>(0);
  const [mistakes, setMistakes] = useState<Mistakes | null>(null);
  const [banner, setBanner] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const isStillOpen = useStillOpen("pathname");
  const form = useFocusFirstError(mistakes);
  const heading = useRef<HTMLHeadingElement>(null);
  const weddingId = useRef<string>(null);
  const router = useRouter();
  const { line, title } = STEPS[step];

  function goTo(next: StepIndex) {
    flushSync(() => {
      setStep(next);
      setMistakes(null);
      setBanner(null);
    });
    // Screen readers then read the new step, and phones scroll back to its top.
    heading.current?.focus();
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const answers = {
      ...readDetails(event.currentTarget),
      creatorIs: readField(event.currentTarget, "creatorIs"),
    };
    setBanner(null);
    const empty = findEmpty(answers, STEPS[step].fields);
    if (empty) return setMistakes(empty);
    if (step < 2) return goTo((step + 1) as StepIndex);

    if (!mayStart()) return;
    setMistakes(null);
    weddingId.current ??= newId();
    const input = { ...answers, weddingId: weddingId.current };
    startTransition(async () => {
      const result = await send(() => createWeddingAction(input));
      if (result.ok) {
        if (!isStillOpen()) return;
        router.replace(`/weddings/${result.data.weddingId}/welcome`);
        return;
      }
      const fields = result.error.fields ?? {};
      const wrongStep = STEPS.findIndex((s) => s.fields.some((name) => name in fields));
      startTransition(() => {
        if (wrongStep === -1) return setBanner(result.error);
        setStep(wrongStep as StepIndex);
        setMistakes(fields);
      });
    });
  }

  return (
    <main className="selection:bg-mint-light selection:text-heading bg-page flex min-h-dvh lg:items-center lg:justify-center lg:p-10 short:p-5">
      <div className="lg:bg-card lg:border-line/60 lg:shadow-soft flex w-full flex-col lg:grid lg:h-[calc(100dvh-5rem)] lg:max-h-190 lg:min-h-145 lg:max-w-280 lg:grid-cols-12 lg:overflow-hidden lg:rounded-xl lg:border short:h-[calc(100dvh-2.5rem)]">
        <StepArt line={line} step={step} />

        <section className="mx-auto flex w-full max-w-120 flex-1 flex-col px-6 pt-7 pb-8 lg:col-span-7 lg:max-w-none lg:px-14 lg:py-12 short:py-8">
          <div className="mb-8 hidden items-center gap-3 lg:flex short:mb-5">
            <Image src={logo} alt="" className="size-9" priority />
            <span className="text-heading text-lg font-semibold">The Wedding Desk</span>
          </div>
          {step === 0 && <RemovalNotice removals={removals} />}
          <p className="text-muted mb-2 text-sm font-medium">Step {step + 1} of 3</p>
          <div aria-hidden className="bg-chip h-1.5 overflow-hidden rounded-full">
            <div
              className={`bg-main h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${["w-1/3", "w-2/3", "w-full"][step]}`}
            />
          </div>

          <h1
            ref={heading}
            id="step-title"
            tabIndex={-1}
            className="text-heading mt-8 mb-6 font-serif text-[32px] leading-10 text-balance outline-none short:mt-6 short:mb-4"
          >
            {title}
          </h1>
          {banner && <SaveErrorBanner error={banner} />}
          <form ref={form} id="onboarding" onSubmit={submit} noValidate>
            <div hidden={step !== 0}>
              <CreatorField error={mistakes?.creatorIs} labelId="step-title" />
            </div>
            <div hidden={step !== 1}>
              <CoupleFields mistakes={mistakes ?? {}} />
            </div>
            <div hidden={step !== 2}>
              <DayAndPlaceFields mistakes={mistakes ?? {}} today={today} />
              <p className="text-muted mt-5 text-sm leading-[22px] short:mt-4">
                You can change these later.
              </p>
            </div>
          </form>

          <div className="mt-auto flex flex-col-reverse gap-3 pt-8 lg:flex-row lg:items-center lg:justify-between short:pt-5">
            {step === 0 && hasOtherWedding ? (
              <Link
                href="/weddings"
                prefetch={false}
                className="border-line text-heading hover:border-heading rounded-lg border px-7 py-3.5 text-center text-[15px] leading-5 font-semibold transition short:py-2.5"
              >
                Cancel
              </Link>
            ) : step === 0 ? (
              <LogOutButton look="quiet" />
            ) : (
              <button
                type="button"
                disabled={pending}
                onClick={() => goTo((step - 1) as StepIndex)}
                className="border-line text-heading hover:border-heading focus-visible:outline-main rounded-lg border px-7 py-3.5 text-[15px] leading-5 font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.99] disabled:opacity-70 short:py-2.5"
              >
                Back
              </button>
            )}
            <div>
              <SubmitButton form="onboarding" pending={pending}>
                {step < 2
                  ? "Continue"
                  : pending
                    ? "Creating your wedding…"
                    : "Create our wedding"}
              </SubmitButton>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
