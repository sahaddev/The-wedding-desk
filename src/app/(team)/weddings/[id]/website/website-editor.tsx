"use client";

import {
  type FormEvent,
  type SubmitEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { flushSync } from "react-dom";
import {
  ErrorBanner,
  SaveErrorBanner,
  SubmitButton,
  useFocusFirstError,
} from "@/app/(auth)/form-parts";
import { PublicSite, SitePage } from "@/app/_site/site";
import { useUploads } from "@/app/_photos/use-uploads";
import { useOneAtATime } from "@/app/one-at-a-time";
import { weddingDaySpan } from "@/lib/dates";
import type { ActionError } from "@/lib/result";
import { findSlugProblem } from "@/lib/slugs";
import {
  DEFAULT_STORY_TITLE,
  type WebsiteContent,
  type WebsiteDetails,
  type WebsiteSettings,
} from "@/modules/weddings/website-types";
import type { Wedding } from "@/modules/weddings/weddings";
import { THEMES } from "@/themes/themes";
import { type Merge, mergeEdits } from "../../merge";
import { MergeBanner } from "../../merge-banner";
import type { Mistakes } from "../../new/step-fields";
import { send } from "../../send";
import { UnsavedGuard } from "../../unsaved-guard";
import { buttonClass } from "../button-class";
import { Icon } from "../icons";
import { getLatestWebsiteAction, updateWebsiteAction } from "./actions";
import {
  DETAIL_NAMES,
  isSame,
  LABELS,
  pickDetails,
  readWebsiteDetails,
  spellOut,
} from "./details";
import { CouplePhotoCard } from "./couple-photo";
import { WebsiteFields } from "./fields";
import { PublishButtons } from "./publish";

/** The website's form, with a phone beside it that shows what is typed straight away. */
export function WebsiteEditor({
  wedding,
  saved,
  now,
}: {
  wedding: Wedding;
  saved: WebsiteSettings;
  now: number;
}) {
  // The details this form started from. The server only saves over these.
  const [opened, setOpened] = useState(() => pickDetails(saved));
  const [typed, setTyped] = useState(opened);
  const [start, setStart] = useState(opened);
  const [round, setRound] = useState(0);
  const [merge, setMerge] = useState<Merge<WebsiteDetails> | null>(null);
  const [mistakes, setMistakes] = useState<Mistakes | null>(null);
  // Fields changed since those mistakes were found, which may be right by now.
  const [corrected, setCorrected] = useState<ReadonlySet<string>>(new Set());
  /** The address someone typed here that a teammate's publishing made impossible. */
  const [lostSlug, setLostSlug] = useState<string | null>(null);
  const [banner, setBanner] = useState<ActionError | "unsaved" | null>(null);
  const [wasSaved, setWasSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const mayStart = useOneAtATime(pending);
  const form = useFocusFirstError(mistakes);
  const message = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDialogElement>(null);
  const edited = new Set(DETAIL_NAMES.filter((name) => typed[name] !== opened[name]));
  const hasChanges = edited.size > 0;
  // Kept here, because the fields start again after each save.
  const photo = useUploads({ weddingId: wedding.id, purpose: "couple" });

  /** A new round makes the fields start again from these details. */
  function restart(details: WebsiteDetails, base: WebsiteDetails) {
    setOpened(base);
    setTyped(details);
    setStart(details);
    setRound((count) => count + 1);
  }

  // The page can come up to date by itself, such as after someone else's change. With
  // something typed, the form stays as it is, and saving finds the difference.
  const [shown, setShown] = useState(saved);
  if (saved !== shown) {
    setShown(saved);
    const latest = pickDetails(saved);
    if (!hasChanges && !pending && !isSame(latest, opened)) restart(latest, latest);
    // The address box is locked from now on, so it can't keep an address that wasn't saved.
    else if (saved.isPublished && typed.slug !== latest.slug) {
      setLostSlug(typed.slug);
      restart({ ...typed, slug: latest.slug }, { ...opened, slug: latest.slug });
    }
  }

  useEffect(() => {
    if (banner || merge || lostSlug)
      message.current?.scrollIntoView({ block: "nearest" });
  }, [banner, merge, lostSlug]);

  function showTyped({ currentTarget, target }: FormEvent<HTMLFormElement>) {
    const { name } = target as HTMLInputElement;
    setCorrected((names) => new Set(names).add(name));
    flushSync(() => {}); // so the fields hold their new values before they are read
    setTyped(readWebsiteDetails(currentTarget));
    setWasSaved(false);
    if (banner === "unsaved") setBanner(null);
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const details = readWebsiteDetails(event.currentTarget);
    const slug = findSlugProblem(details.slug);
    setBanner(null);
    showMistakes(slug ? { slug } : null);
    if (slug || !mayStart()) return;
    startTransition(async () => {
      const result = await send(() =>
        updateWebsiteAction(wedding.id, { ...details, opened }),
      );
      if (result.ok) {
        const latest = pickDetails(result.data);
        return startTransition(() => {
          setMerge(null);
          setLostSlug(null);
          restart(latest, latest);
          setWasSaved(true);
        });
      }
      const { code, fields } = result.error;
      // About the address, it is either taken or locked by someone's publishing.
      if (code === "CONFLICT" && (!fields || fields.slug)) {
        return showLatest(details, result.error);
      }
      startTransition(() => showError(result.error));
    });
  }

  function showMistakes(found: Mistakes | null) {
    setMistakes(found);
    setCorrected(new Set());
  }

  function showError(error: ActionError) {
    if (error.fields) showMistakes(error.fields);
    else setBanner(error);
  }

  /** Someone else saved first. Shows what they changed and keeps what was typed here. */
  async function showLatest(details: WebsiteDetails, error: ActionError) {
    const result = await send(() => getLatestWebsiteAction(wedding.id));
    startTransition(() => {
      if (!result.ok) return showError(result.error);
      const { isPublished } = result.data;
      if (error.fields && !isPublished) return showError(error); // the address is taken
      const latest = pickDetails(result.data);
      const merged = mergeEdits(DETAIL_NAMES, opened, details, latest);
      // An address can't change any more once someone has published the website.
      const isLost = isPublished && merged.details.slug !== latest.slug;
      if (isLost) merged.details.slug = latest.slug;
      setLostSlug(isLost ? details.slug : null);
      setMerge(merged.changes.length > 0 || !isLost ? merged : null);
      restart(merged.details, latest);
    });
  }

  const { brideName, groomName, weddingDate, timeZone } = wedding;
  const site: WebsiteContent = {
    theme: typed.theme,
    brideName,
    groomName,
    weddingDate,
    daySpan: weddingDate ? weddingDaySpan(weddingDate, timeZone) : null,
    storyTitle: typed.storyTitle ?? DEFAULT_STORY_TITLE,
    story: typed.story,
    livePath: "",
    couplePhotoUrl: saved.couplePhotoUrl,
  };

  return (
    <>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="text-heading font-serif text-[32px] leading-10 lg:text-[44px] lg:leading-[52px]">
            Website
          </h1>
          <p
            role="status"
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm leading-5 font-medium ${saved.isPublished ? "bg-mint-light/70 text-heading" : "bg-chip text-muted"}`}
          >
            <span
              aria-hidden
              className={`size-2 rounded-full ${saved.isPublished ? "bg-main" : "bg-bronze"}`}
            />
            {saved.isPublished ? "Published" : "Not published"}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:justify-end lg:pt-2">
          <button
            type="button"
            onClick={() => preview.current?.showModal()}
            className={buttonClass("row")}
          >
            <Icon name="website" className="size-4.5" />
            Preview
          </button>
          <PublishButtons
            weddingId={wedding.id}
            saved={saved}
            opened={opened}
            hasChanges={hasChanges}
            onUnsaved={() => setBanner("unsaved")}
          />
        </div>
      </div>

      <div className="mt-6 grid gap-8 lg:mt-8 xl:grid-cols-[1fr_24rem] xl:items-start xl:gap-10">
        {photo.isSending ? (
          <UnsavedGuard
            when
            title="Stop uploading?"
            stay="Stay here"
            goOn="Leave"
            onLeave={photo.stop}
          >
            {hasChanges
              ? "Your photo hasn’t finished uploading, and what you changed on this page will be lost."
              : "Your photo hasn’t finished uploading, so it won’t be saved."}
          </UnsavedGuard>
        ) : (
          <UnsavedGuard when={hasChanges} />
        )}
        <form ref={form} onSubmit={submit} onChange={showTyped} noValidate>
          {/* Saving starts the fields again, so nothing can be typed meanwhile. */}
          <div inert={pending}>
            <WebsiteFields
              key={round}
              weddingId={wedding.id}
              couple={wedding}
              start={start}
              typed={typed}
              saved={saved}
              edited={edited}
              couplePhoto={
                <CouplePhotoCard uploads={photo} saved={saved} weddingId={wedding.id} />
              }
              mistakes={Object.fromEntries(
                Object.entries(mistakes ?? {}).filter(([name]) => !corrected.has(name)),
              )}
            />
          </div>
          <div ref={message} className="mt-6 scroll-mt-20 scroll-mb-28">
            {banner === "unsaved" && (
              <ErrorBanner>Save your changes first, then publish.</ErrorBanner>
            )}
            {banner && banner !== "unsaved" && <SaveErrorBanner error={banner} />}
            {!banner && lostSlug && (
              <ErrorBanner>
                <span className="wrap-anywhere">
                  Someone else published this website while you were editing, so its
                  address can’t change now. We put “{opened.slug}” back in place of “
                  {lostSlug}”.
                  {hasChanges &&
                    " Your other changes are still here, but they aren’t saved yet."}
                </span>
              </ErrorBanner>
            )}
            {!banner && merge && (
              <MergeBanner
                key={round}
                merge={merge}
                subject="website"
                labels={LABELS}
                spellOut={spellOut}
              />
            )}
          </div>
          <div className="bg-page flex flex-col gap-2 max-md:sticky max-md:bottom-0 max-md:-mx-4 max-md:px-4 max-md:py-3 md:flex-row md:items-center md:justify-end md:gap-5">
            <p
              role="status"
              className="text-bronze text-center text-sm leading-5 font-medium"
            >
              {hasChanges ? "Changes are not saved yet." : wasSaved && "Saved."}
            </p>
            <div className="md:w-auto">
              <SubmitButton pending={pending} nothingToSave={!hasChanges}>
                {pending ? "Saving…" : "Save changes"}
              </SubmitButton>
            </div>
          </div>
        </form>

        <section
          aria-label="Preview on a phone"
          className="hidden xl:sticky xl:top-8 xl:block"
        >
          <div className="bg-body shadow-soft rounded-[36px] p-2.5">
            {/* Focusable, so the arrow keys can scroll it. */}
            <div
              tabIndex={0}
              role="group"
              aria-label="Your website on a phone"
              className="focus-visible:outline-main h-[min(44rem,calc(100dvh-9rem))] overflow-x-hidden overflow-y-auto rounded-[28px] focus-visible:outline-2"
            >
              <Draft site={site} now={now} />
            </div>
          </div>
          <p className="text-muted mt-3 text-center text-sm">
            Live preview • {THEMES.find(({ id }) => id === typed.theme)?.name}
          </p>
        </section>
      </div>

      <dialog
        ref={preview}
        aria-label="Preview of your website"
        className="bg-page fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none"
      >
        <div className="flex h-full flex-col">
          <div className="border-line/60 flex items-center justify-between gap-3 border-b px-4 py-2">
            <p className="text-heading text-[15px] font-semibold">
              Preview{hasChanges && ", with your unsaved changes"}
            </p>
            <form method="dialog">
              <button
                aria-label="Close the preview"
                className="text-muted hover:text-heading flex size-11 items-center justify-center rounded-lg transition-colors"
              >
                <Icon name="close" />
              </button>
            </form>
          </div>
          <div className="min-h-0 grow overflow-x-hidden overflow-y-auto">
            <Draft site={site} now={now} />
          </div>
        </div>
      </dialog>
    </>
  );
}

/** The same page that guests get. Its links lead nowhere here. */
const Draft = ({ site, now }: { site: WebsiteContent; now: number }) => (
  <div inert className="min-h-full">
    <SitePage theme={site.theme} className="min-h-full">
      <PublicSite site={site} now={now} />
    </SitePage>
  </div>
);
