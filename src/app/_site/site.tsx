import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Icon } from "@/app/(team)/weddings/[id]/icons";
import { formatDay } from "@/lib/dates";
import type { WebsiteContent } from "@/modules/weddings/website-types";
import { themeFonts } from "@/themes/fonts";
import { isClassic, type ThemeId } from "@/themes/themes";
import { Countdown } from "./countdown";
import { Backdrop, Jaali } from "./decor";

/**
 * A guest page in the couple's theme. Everything inside follows this page's own width, not
 * the window's, so the team's preview shows what a phone shows.
 */
export function SitePage({
  theme,
  className = "min-h-dvh",
  children,
}: {
  theme: ThemeId;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-theme={theme}
      className={`${themeFonts} bg-page text-main @container relative isolate flex flex-col ${className}`}
    >
      <Backdrop theme={theme} />
      {children}
    </div>
  );
}

const initial = (name: string) => ([...name.trim()][0] ?? "").toUpperCase();

export const initials = (brideName: string, groomName: string) =>
  `${initial(brideName)} & ${initial(groomName)}`;

/** The longest name without a break that fits a small phone at full size. */
const FULL_SIZE_LETTERS = 11;

/** The couple's names, smaller when one is too long for a line, like Balasubramaniam. */
export function Names({
  brideName,
  groomName,
  className,
}: {
  brideName: string;
  groomName: string;
  className: string;
}) {
  const names = `${brideName} & ${groomName}`;
  const longest = Math.max(...names.split(/[\s-]+/).map((word) => word.length));
  const fit = Math.max(0.5, Math.min(1, FULL_SIZE_LETTERS / longest));
  return (
    <h1
      style={{ "--site-names-fit": fit } as CSSProperties}
      className={`site-names text-names max-w-full text-center text-balance wrap-anywhere ${className}`}
    >
      {names}
    </h1>
  );
}

const frames = {
  arch: ["rounded-t-full rounded-b-xl", "rounded-t-full rounded-b-lg"],
  // A wide arch keeps a round top without squeezing the text at its sides.
  wideArch: ["rounded-t-[240px] rounded-b-xl", "rounded-t-[232px] rounded-b-lg"],
};

const straightFrames = {
  arch: ["rounded-t-full", "rounded-t-full"],
  wideArch: ["rounded-t-[240px]", "rounded-t-[232px]"],
};

const lines = {
  "green-gold": ["border-line", "border-gold/60"],
  "red-gold": ["border-gold", "border-gold/60"],
  "soft-floral": ["border-bronze/60", "border-bronze/35"],
  modern: ["border-bronze/60", "border-bronze/35"],
};

/** Two fine lines around the couple's names: an arch, or a square in the Modern theme. */
export function Frame({
  theme,
  shape,
  className,
  children,
}: {
  theme: ThemeId;
  shape: keyof typeof frames;
  className: string;
  children: ReactNode;
}) {
  const [outer, inner] =
    theme === "modern" ? ["", ""] : (isClassic(theme) ? straightFrames : frames)[shape];
  const [outerLine, innerLine] = lines[theme];
  return (
    <div className={`${outerLine} bg-card shadow-soft border p-2.5 ${outer}`}>
      <div
        className={`${innerLine} flex flex-col items-center justify-center border text-center ${inner} ${className}`}
      >
        {children}
      </div>
    </div>
  );
}

// Portrait frames, like the designs: wider for the two softer themes.
const photoFrames = {
  "green-gold": "h-42 w-28 @2xl:h-52 @2xl:w-36",
  "red-gold": "h-42 w-28 @2xl:h-52 @2xl:w-36",
  "soft-floral": "h-59 w-39 @2xl:h-75 @2xl:w-59",
  modern: "h-52 w-39 @2xl:h-65 @2xl:w-56",
};

/** The couple's photo in the theme's frame. */
export function CouplePhoto({ site }: { site: WebsiteContent }) {
  const { theme, couplePhotoUrl, brideName, groomName } = site;
  if (!couplePhotoUrl) return null;
  const isModern = theme === "modern";
  return (
    <div
      className={`bg-card shadow-soft border p-2.5 ${lines[theme][0]} ${isModern ? "" : isClassic(theme) ? "rounded-t-full" : "rounded-t-full rounded-b-xl"}`}
    >
      <Image
        // A new link shows the same photo, so the size of the frame is all that matters.
        src={couplePhotoUrl}
        alt={`${brideName} and ${groomName}`}
        width={472}
        height={600}
        unoptimized
        loading="eager"
        className={`bg-section object-cover object-[50%_30%] ${photoFrames[theme]} ${isModern ? "" : isClassic(theme) ? "rounded-t-full" : "rounded-t-full rounded-b-lg"}`}
      />
    </div>
  );
}

/** The general website. It has no event, venue, city or time, because anyone can open it. */
export function PublicSite({ site, now }: { site: WebsiteContent; now: number }) {
  const { theme, brideName, groomName, weddingDate, daySpan } = site;
  return (
    <main className="mx-auto flex w-full max-w-180 grow flex-col gap-16 px-6 pt-14 @2xl:gap-24 @2xl:pt-24">
      <header className="flex flex-col items-center text-center">
        {site.couplePhotoUrl ? (
          <CouplePhoto site={site} />
        ) : (
          <Frame
            theme={theme}
            shape="arch"
            className={
              isClassic(theme)
                ? "h-42 w-28 @2xl:h-52 @2xl:w-36"
                : "h-59 w-39 gap-3 @2xl:h-75 @2xl:w-59 @2xl:gap-4"
            }
          >
            {theme === "modern" && <Jaali className="size-7 @2xl:size-8" />}
            <p
              aria-hidden
              className={`site-title text-names text-[28px] leading-9 whitespace-nowrap ${isClassic(theme) ? "@2xl:text-[32px] @2xl:leading-10" : "@2xl:text-[40px] @2xl:leading-12"}`}
            >
              {initials(brideName, groomName)}
            </p>
          </Frame>
        )}
        <Names brideName={brideName} groomName={groomName} className="mt-9 @2xl:mt-12" />
        {weddingDate && (
          <p className="text-bronze mt-3 text-base font-medium @2xl:mt-4 @2xl:text-lg">
            {formatDay(weddingDate)}
          </p>
        )}
      </header>
      {daySpan && <Countdown daySpan={daySpan} now={now} look="figures" />}
      <Story site={site} />
      <WatchLive site={site} place="website" />
      <MadeWith />
    </main>
  );
}

/** Left out until the couple has written one. */
export function Story({
  site: { theme, storyTitle, story },
}: {
  site: Pick<WebsiteContent, "theme" | "storyTitle" | "story">;
}) {
  if (!story) return null;
  return (
    <section aria-labelledby="story-title" className="text-center @2xl:px-6">
      <SiteHeading theme={theme} id="story-title">
        {storyTitle}
      </SiteHeading>
      <p
        className={`text-muted mt-6 text-base leading-[26px] whitespace-pre-line wrap-anywhere @2xl:text-lg @2xl:leading-7 ${isClassic(theme) ? "text-left @2xl:text-center" : ""}`}
      >
        {story}
      </p>
    </section>
  );
}

export function SiteHeading({
  theme,
  id,
  children,
}: {
  theme: ThemeId;
  id: string;
  children: ReactNode;
}) {
  const line = isClassic(theme) ? "bg-gold hidden @2xl:block" : "bg-bronze/70";
  return (
    <h2
      id={id}
      className="site-title text-names flex items-center justify-center gap-3 text-[28px] leading-9 @2xl:text-[32px] @2xl:leading-10"
    >
      <span aria-hidden className={`h-px w-8 shrink-0 ${line}`} />
      <span className="min-w-0 text-balance wrap-anywhere">{children}</span>
      <span aria-hidden className={`h-px w-8 shrink-0 ${line}`} />
    </h2>
  );
}

/** On a family's page "Send reply" is the main button, so this one looks different there. */
export function WatchLive({
  site: { theme, livePath },
  place,
}: {
  site: Pick<WebsiteContent, "theme" | "livePath">;
  place: "website" | "family";
}) {
  const isBanner = isClassic(theme) && place === "family";
  const button = isBanner
    ? "bg-gold text-heading hover:bg-gold-light focus-visible:outline-gold-light"
    : `focus-visible:outline-main w-full @2xl:w-auto ${place === "website" ? "bg-main text-card hover:bg-heading" : "border-main text-main hover:bg-main hover:text-card border"}`;
  return (
    <section
      className={`shadow-soft flex flex-col items-center gap-6 rounded-xl p-7 text-center @2xl:p-10 ${isBanner ? "bg-main" : "bg-card border-line justify-between border @2xl:flex-row @2xl:text-left"}`}
    >
      <p
        className={
          isBanner
            ? "site-title text-card text-xl leading-7 text-balance @2xl:text-2xl @2xl:leading-8"
            : "text-body text-base leading-[26px] @2xl:text-lg"
        }
      >
        Can’t be there? Watch the wedding live
      </p>
      <Link
        href={livePath}
        prefetch={false}
        className={`flex shrink-0 items-center justify-center gap-2 rounded-lg px-7 py-3.5 text-[15px] leading-5 font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 ${button}`}
      >
        <Icon name="liveStream" />
        Watch live
      </Link>
    </section>
  );
}

export function MadeWith() {
  return (
    <footer className="text-muted mt-auto pt-6 pb-10 text-center text-sm">
      Made with <span className="text-main font-medium">The Wedding Desk</span>
    </footer>
  );
}
