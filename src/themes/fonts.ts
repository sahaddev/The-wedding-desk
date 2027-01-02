import { Cormorant_Garamond, Great_Vibes } from "next/font/google";

// Red and Gold uses the first, and Soft Floral both. Without `preload`, a phone downloads
// them only when a page really shows that theme.
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-cormorant",
  preload: false,
});
const greatVibes = Great_Vibes({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-great-vibes",
  preload: false,
});

export const themeFonts = `${cormorant.variable} ${greatVibes.variable}`;
