import { tidySlug } from "@/lib/slugs";
import { hasVisibleText } from "@/lib/visible-text";
import {
  DEFAULT_STORY_TITLE,
  type WebsiteDetails,
  type WebsiteSettings,
} from "@/modules/weddings/website-types";
import { type ThemeId, THEMES } from "@/themes/themes";
import { readField } from "../../answers";

export const LABELS: Record<keyof WebsiteDetails, string> = {
  theme: "Theme",
  storyTitle: "Story heading",
  story: "Your story",
  youtubeUrl: "YouTube Live link",
  slug: "Website address",
};

export const DETAIL_NAMES = Object.keys(LABELS) as (keyof WebsiteDetails)[];

/** Only what the form holds, without the published state. */
export const pickDetails = ({
  theme,
  storyTitle,
  story,
  youtubeUrl,
  slug,
}: WebsiteSettings): WebsiteDetails => ({ theme, storyTitle, story, youtubeUrl, slug });

export const isSame = (one: WebsiteDetails, other: WebsiteDetails) =>
  DETAIL_NAMES.every((name) => one[name] === other[name]);

export function readWebsiteDetails(form: HTMLFormElement): WebsiteDetails {
  const optional = (name: string) => {
    // Forms send line breaks as two characters, but they are saved as one.
    const value = readField(form, name).replaceAll("\r\n", "\n");
    return hasVisibleText(value) ? value : null;
  };
  const title = optional("storyTitle");
  return {
    theme: readField(form, "theme") as ThemeId,
    storyTitle: title === DEFAULT_STORY_TITLE ? null : title,
    story: optional("story"),
    youtubeUrl: optional("youtubeUrl"),
    slug: tidySlug(readField(form, "slug")),
  };
}

/** What someone did to a detail, like "chose Modern" or "cleared it". */
export function spellOut(name: keyof WebsiteDetails, details: WebsiteDetails): string {
  const value = details[name];
  if (value === null) return "cleared it";
  if (name === "theme")
    return `chose ${THEMES.find(({ id }) => id === value)?.name ?? value}`;
  // A whole story is too long for a message.
  if (value.length > 80) return `wrote “${value.slice(0, 80).trimEnd()}…”`;
  return `entered “${value}”`;
}
