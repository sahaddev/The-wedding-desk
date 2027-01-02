"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Field, FieldError, FieldLabel, inputClass } from "@/app/(auth)/form-parts";
import { cardClass } from "@/app/_home/ui";
import { Jaali } from "@/app/_site/decor";
import { initials } from "@/app/_site/site";
import { findSlugProblem, SLUG_MAX } from "@/lib/slugs";
import {
  DEFAULT_STORY_TITLE,
  STORY_MAX,
  type WebsiteDetails,
  type WebsiteSettings,
} from "@/modules/weddings/website-types";
import { themeFonts } from "@/themes/fonts";
import { isClassic, type ThemeId, THEMES } from "@/themes/themes";
import type { Mistakes } from "../../new/step-fields";
import { send } from "../../send";
import { CopyButton } from "../copy-button";
import { Icon } from "../icons";
import { isAddressFreeAction } from "./actions";

/** The five cards of the form. `start` is only what they hold at first. */
export function WebsiteFields({
  weddingId,
  couple,
  start,
  typed,
  saved,
  edited,
  couplePhoto,
  mistakes,
}: {
  weddingId: string;
  couple: { brideName: string; groomName: string };
  start: WebsiteDetails;
  typed: WebsiteDetails;
  saved: WebsiteSettings;
  edited: ReadonlySet<keyof WebsiteDetails>;
  /** Saves by itself, apart from the form. */
  couplePhoto: ReactNode;
  mistakes: Mistakes;
}) {
  return (
    <div className="space-y-6">
      <Card title="Theme" note="Also changes your families’ invitation pages.">
        <ThemeChoices
          initial={start.theme}
          letters={initials(couple.brideName, couple.groomName)}
        />
        {mistakes.theme && <FieldError id="theme-note">{mistakes.theme}</FieldError>}
      </Card>

      <Card
        title="Couple photo"
        note="Shown on your website and your families’ invitations. It’s saved as soon as you choose it."
      >
        {couplePhoto}
      </Card>

      <Card title="Our story" note="Leave this empty to keep it off your website.">
        <Field
          name="storyTitle"
          label="Heading"
          type="text"
          initial={start.storyTitle ?? DEFAULT_STORY_TITLE}
          placeholder={DEFAULT_STORY_TITLE}
          maxLength={60}
          autoComplete="off"
          edited={edited.has("storyTitle")}
          error={mistakes.storyTitle}
        />
        <StoryField
          initial={start.story ?? ""}
          edited={edited.has("story")}
          error={mistakes.story}
        />
      </Card>

      <Card
        id="live-stream"
        title="Live stream"
        note="Anyone with the live page’s link can watch, even before you publish."
      >
        <Field
          name="youtubeUrl"
          label="YouTube Live link"
          type="text"
          inputMode="url"
          initial={start.youtubeUrl ?? ""}
          placeholder="https://youtube.com/live/…"
          autoComplete="off"
          optional
          edited={edited.has("youtubeUrl")}
          error={mistakes.youtubeUrl}
        />
        <LinkRow link={saved.liveLink}>
          <CopyButton
            text={saved.liveLink}
            label="Copy the live page’s link"
            look="row"
          />
        </LinkRow>
      </Card>

      <Card
        title="Website address"
        note={
          saved.isPublished
            ? "You can’t change this while the website is published."
            : "You can’t change this after publishing. Changing it now also changes the live page’s link."
        }
      >
        <AddressField
          weddingId={weddingId}
          initial={start.slug}
          typed={typed.slug}
          saved={saved}
          edited={edited.has("slug")}
          error={mistakes.slug}
        />
      </Card>
    </div>
  );
}

function Card({
  id,
  title,
  note,
  children,
}: {
  id?: string;
  title: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={`${cardClass} scroll-mt-20 space-y-5 p-5 md:p-8 md:short:p-6`}
    >
      <div>
        <h2 className="text-heading font-serif text-2xl leading-8">{title}</h2>
        <p className="text-muted mt-1 text-sm leading-[22px]">{note}</p>
      </div>
      {children}
    </section>
  );
}

function ThemeChoices({ initial, letters }: { initial: ThemeId; letters: string }) {
  const [chosen, setChosen] = useState(initial);
  return (
    <fieldset>
      <legend className="sr-only">Theme</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {THEMES.map(({ id, name }) => (
          <label
            key={id}
            className={`has-focus-visible:outline-main relative cursor-pointer rounded-xl border-2 p-1.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${chosen === id ? "border-main" : "border-line/60 hover:border-line"}`}
          >
            <input
              type="radio"
              name="theme"
              value={id}
              checked={chosen === id}
              onChange={() => setChosen(id)}
              className="sr-only"
            />
            <ThemeSample theme={id} letters={letters} />
            {chosen === id && (
              <span className="bg-main text-card absolute top-3 right-3 rounded-full p-0.5">
                <Icon name="check" className="size-4" />
              </span>
            )}
            <span className="text-body flex min-h-11 items-center justify-center px-1 text-center text-sm leading-5 font-semibold">
              {name}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The theme's colours, lettering and frame in a few strokes. */
function ThemeSample({ theme, letters }: { theme: ThemeId; letters: string }) {
  return (
    <span
      aria-hidden
      data-theme={theme}
      className={`${themeFonts} bg-page border-line/60 flex h-36 flex-col items-center justify-center gap-3 overflow-hidden rounded-lg border`}
    >
      <span
        className={`border-bronze/60 bg-card flex h-20 w-16 flex-col items-center justify-center gap-1 border ${theme === "modern" ? "" : isClassic(theme) ? "rounded-t-full" : "rounded-t-full rounded-b-lg"}`}
      >
        {theme === "modern" && <Jaali className="size-4" />}
        <span className="site-title text-names text-sm whitespace-nowrap">{letters}</span>
      </span>
      <span className="flex gap-1.5">
        {["bg-main", "bg-bronze", "bg-gold"].map((colour) => (
          <span key={colour} className={`size-3 rounded-round ${colour}`} />
        ))}
      </span>
    </span>
  );
}

function StoryField({
  initial,
  edited,
  error,
}: {
  initial: string;
  edited: boolean;
  error?: string;
}) {
  const [story, setStory] = useState(initial);
  const { length } = story.trim();
  const isTooLong = length > STORY_MAX;
  return (
    <div>
      <FieldLabel name="story" edited={edited} optional>
        Your story
      </FieldLabel>
      <textarea
        id="story"
        name="story"
        rows={8}
        value={story}
        onChange={({ target }) => setStory(target.value)}
        placeholder="How you met, and what this day means to you"
        autoComplete="off"
        aria-invalid={error || isTooLong ? true : undefined}
        aria-describedby={error ? "story-note story-count" : "story-count"}
        className={`${inputClass(Boolean(error) || isTooLong, edited)} block resize-y pr-4`}
      />
      <p
        id="story-count"
        className={`mt-1.5 text-right text-[13px] leading-5 ${isTooLong ? "text-error-deep" : "text-muted"}`}
      >
        {length.toLocaleString("en-IN")} of {STORY_MAX.toLocaleString("en-IN")} characters
      </p>
      {error && <FieldError id="story-note">{error}</FieldError>}
    </div>
  );
}

function AddressField({
  weddingId,
  initial,
  typed,
  saved,
  edited,
  error,
}: {
  weddingId: string;
  initial: string;
  /** What the form holds now, tidied. */
  typed: string;
  saved: WebsiteSettings;
  edited: boolean;
  error?: string;
}) {
  const [answer, setAnswer] = useState<{ slug: string; isFree: boolean } | null>(null);
  const isNew = typed !== saved.slug;
  const problem = isNew ? findSlugProblem(typed) : null;
  const canAsk = isNew && !problem;

  // Asks once someone stops typing. Saving checks again, so a missing answer is harmless.
  useEffect(() => {
    if (!canAsk) return;
    let isOld = false;
    const timer = setTimeout(async () => {
      const result = await send(() => isAddressFreeAction(weddingId, typed));
      if (!isOld && result.ok) setAnswer({ slug: typed, isFree: result.data });
    }, 500);
    return () => {
      isOld = true;
      clearTimeout(timer);
    };
  }, [canAsk, typed, weddingId]);

  const known = canAsk && answer?.slug === typed ? answer : null;
  const wrong =
    error ??
    problem ??
    (known?.isFree === false ? "This address is already taken" : null);
  const base = saved.link.slice(0, -saved.slug.length);
  return (
    <div>
      <Field
        name="slug"
        label="Address"
        type="text"
        initial={initial}
        maxLength={SLUG_MAX}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        readOnly={saved.isPublished}
        required
        edited={edited}
        error={wrong ?? undefined}
      />
      <p
        role="status"
        className="text-main text-sm leading-[22px] font-medium not-empty:mt-2"
      >
        {!wrong && known?.isFree && "This address is available"}
      </p>
      <p className="text-muted mt-2 text-sm leading-[22px] wrap-anywhere">
        {base}
        <span className="text-body font-medium">{typed}</span>
      </p>
    </div>
  );
}

export function LinkRow({ link, children }: { link: string; children: ReactNode }) {
  return (
    <div className="bg-section border-line/60 flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between sm:pl-4">
      <span className="text-body min-w-0 text-[15px] leading-6 wrap-anywhere select-all">
        {link}
      </span>
      {children}
    </div>
  );
}
