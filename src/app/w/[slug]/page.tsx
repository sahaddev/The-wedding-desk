import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { PublicSite, SitePage } from "@/app/_site/site";
import { RefreshOnReturn } from "@/app/refresh-on-return";
import { formatDay } from "@/lib/dates";
import { getPublicWebsite } from "@/modules/weddings/website";

type Props = PageProps<"/w/[slug]">;

const load = cache(async (slug: string) => {
  await connection();
  const site = await getPublicWebsite(slug);
  if (!site) notFound();
  return { site, now: Date.now() };
});

/** The names and the day show when the link is shared in a chat. Both are public. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { site } = await load((await params).slug);
  const names = `${site.brideName} & ${site.groomName}`;
  return {
    title: names,
    description: site.weddingDate
      ? `We are getting married on ${formatDay(site.weddingDate)}.`
      : "We are getting married.",
    robots: { index: false, follow: false },
  };
}

/** A couple's website, for anyone with the link. It exists only while it is published. */
export default async function WeddingWebsitePage({ params }: Props) {
  const { site, now } = await load((await params).slug);
  return (
    <SitePage theme={site.theme}>
      <PublicSite site={site} now={now} />
      <RefreshOnReturn />
    </SitePage>
  );
}
