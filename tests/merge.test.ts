import { expect, it } from "vitest";
import type { WeddingDetails } from "@/modules/weddings/weddings";
import { mergeDetails } from "@/app/(team)/weddings/[id]/edit/merge";

const opened: WeddingDetails = {
  brideName: "Ananya",
  groomName: "Kabir",
  weddingDate: null,
  city: "Udaipur",
  startTime: null,
  timeZone: "Asia/Kolkata",
  venue: null,
  address: null,
  mapUrl: null,
};

it("keeps this person's change and takes the other person's", () => {
  const typed = { ...opened, city: "Jaipur" };
  const latest = { ...opened, weddingDate: "2027-02-14" };
  expect(mergeDetails(opened, typed, latest)).toMatchObject({
    details: { ...opened, city: "Jaipur", weddingDate: "2027-02-14" },
    changes: [{ name: "weddingDate", clashes: false }],
  });
});

it("keeps what was typed when both changed the same detail, and says so", () => {
  const typed = { ...opened, city: "Jaipur" };
  const latest = { ...opened, city: "Jodhpur" };
  expect(mergeDetails(opened, typed, latest)).toMatchObject({
    details: typed,
    changes: [{ name: "city", clashes: true }],
  });
});

it("doesn't call it a clash when both entered the same thing", () => {
  const same = { ...opened, city: "Jaipur" };
  expect(mergeDetails(opened, same, { ...same, groomName: "Kabeer" })).toMatchObject({
    details: { ...same, groomName: "Kabeer" },
    changes: [
      { name: "groomName", clashes: false },
      { name: "city", clashes: false },
    ],
  });
});

it("covers the time and place, and drops the time when the date is removed", () => {
  const dated = { ...opened, weddingDate: "2027-02-14" };
  const typed = { ...dated, startTime: "17:30", venue: "Lakeview Palace" };
  const latest = { ...dated, weddingDate: null, venue: "City Palace" };
  expect(mergeDetails(dated, typed, latest)).toMatchObject({
    details: { weddingDate: null, startTime: null, venue: "Lakeview Palace" },
    changes: [
      { name: "weddingDate", clashes: false },
      { name: "venue", clashes: true },
    ],
  });
});
