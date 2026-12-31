import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { MadeWith, Names, SitePage } from "@/app/_site/site";
import { Icon } from "@/app/(team)/weddings/[id]/icons";
import { RefreshOnReturn } from "@/app/refresh-on-return";
import { youTubePlayer } from "@/lib/youtube";
import { getLivePage } from "@/modules/weddings/website";

type Props = PageProps<"/w/[slug]/live">;

const load = cache(async (slug: string) => {
  await connection();
  return (await getLivePage(slug)) ?? notFound();
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { brideName, groomName } = await load((await params).slug);
  return {
    title: `Watch live | ${brideName} & ${groomName}`,
    description: "Watch the wedding live.",
    robots: { index: false, follow: false },
  };
}

/** The live video, for anyone with the link. It also works before the website is published. */
export default async function LiveStreamPage({ params }: Props) {
  const page = await load((await params).slug);
  const { theme, brideName, groomName, youtubeVideoId, isOver, websitePath } = page;
  return (
    <SitePage theme={theme}>
      <main
        className={`mx-auto flex w-full max-w-240 grow flex-col px-4 @2xl:px-6 ${theme === "red-gold" ? "pt-16 @2xl:pt-24" : "pt-6 @2xl:pt-12"}`}
      >
        {websitePath && (
          <Link
            href={websitePath}
            prefetch={false}
            className="text-main hover:text-heading focus-visible:outline-main flex items-center gap-2 self-start rounded py-2 text-[15px] leading-5 font-semibold focus-visible:outline-2"
          >
            <Icon name="back" className="size-4.5" />
            Back to the website
          </Link>
        )}
        <Names brideName={brideName} groomName={groomName} className="mt-6" />
        <span aria-hidden className="bg-gold mx-auto mt-5 h-px w-16" />
        <div className="bg-card border-line shadow-soft mt-8 rounded-xl border p-2 @2xl:mt-12 @2xl:p-3">
          {youtubeVideoId ? (
            <iframe
              src={youTubePlayer(youtubeVideoId)}
              title={`Live video of ${brideName} and ${groomName}’s wedding`}
              // YouTube needs to know the site, and gets only its domain.
              referrerPolicy="strict-origin"
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              className="bg-body block aspect-video w-full rounded-lg"
            />
          ) : (
            <div className="flex min-h-52 flex-col items-center justify-center gap-4 rounded-lg px-6 py-10 text-center @2xl:aspect-video">
              <span className="bg-section border-line text-bronze flex size-20 items-center justify-center rounded-full border">
                <Icon name="liveStream" className="size-8" />
              </span>
              <p className="text-body max-w-88 text-base leading-[26px] text-balance @2xl:text-lg">
                {isOver
                  ? "The wedding day has passed, and there is no video here."
                  : "The live stream isn’t ready yet. Please check back on the wedding day."}
              </p>
            </div>
          )}
        </div>
        <MadeWith />
      </main>
      <RefreshOnReturn />
    </SitePage>
  );
}
