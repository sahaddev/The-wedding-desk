/**
 * The looks a couple can choose from, for the website and their families' pages. The
 * colours and lettering of each are in `colors.css`, under the same id.
 */
export const THEMES = [
  { id: "green-gold", name: "Green and Gold" },
  { id: "red-gold", name: "Red and Gold" },
  { id: "soft-floral", name: "Soft Floral" },
  { id: "modern", name: "Modern" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const THEME_IDS = THEMES.map(({ id }) => id) as [ThemeId, ...ThemeId[]];
export const DEFAULT_THEME: ThemeId = "green-gold";

/** Green and Gold and Red and Gold share one layout: a plain arch, and gold on colour. */
export const isClassic = (theme: ThemeId) =>
  theme === "green-gold" || theme === "red-gold";

/** Weddings from before the themes had names hold `theme-1`, which was this default. */
export const readTheme = (saved: string): ThemeId =>
  THEME_IDS.find((id) => id === saved) ?? DEFAULT_THEME;
