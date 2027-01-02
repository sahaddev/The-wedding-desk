import { expect, it } from "vitest";
import { findSlugProblem, SLUG_MAX, tidySlug } from "@/lib/slugs";

it("tidies what someone types", () => {
  expect(tidySlug("  Tanya  Vikram ")).toBe("tanya-vikram");
});

it.each(["tanya-vikram", "tv2", "a".repeat(SLUG_MAX)])("accepts %s", (slug) => {
  expect(findSlugProblem(slug)).toBeNull();
});

it.each([
  "",
  "tv",
  "-tanya",
  "tanya-",
  "tanya--vikram",
  "tanya/live",
  "tanya.vikram",
  "तान्या",
  "a".repeat(SLUG_MAX + 1),
])("refuses %s", (slug) => {
  expect(findSlugProblem(slug)).toEqual(expect.any(String));
});
