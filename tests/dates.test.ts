import { describe, expect, it } from "vitest";
import {
  countdown,
  formatClockTime,
  formatDay,
  formatDayWithWeekday,
  indianToday,
  latestWeddingDay,
} from "@/lib/dates";
import { describeZone, zoneLetters } from "@/lib/time-zones";

// 11.30 pm on 13 Feb in London is already 5 am on 14 Feb in India.
const EARLY_IN_INDIA = new Date("2027-02-13T23:30:00Z");

describe("days in India", () => {
  it("changes the day at midnight in India", () => {
    expect(indianToday(new Date("2027-02-13T18:29:59Z"))).toBe("2027-02-13");
    expect(indianToday(new Date("2027-02-13T18:30:00Z"))).toBe("2027-02-14");
  });

  it("spells a day out", () => {
    expect(formatDay("2027-11-23")).toBe("23 November 2027");
    expect(formatDay("2027-06-05")).toBe("5 June 2027");
    expect(formatDayWithWeekday("2027-02-14")).toBe("Sunday, 14 February 2027");
  });

  it("allows a wedding up to 5 years ahead", () => {
    expect(latestWeddingDay("2027-02-14")).toBe("2032-02-14");
    expect(latestWeddingDay("2028-02-29")).toBe("2033-02-28");
  });

  it.each([
    ["2027-04-01", "46 days to go"],
    ["2027-02-15", "1 day to go"],
    ["2027-02-14", "Today is the day"],
    ["2027-02-13", null],
  ])("counts down to %s", (day, expected) => {
    expect(countdown(day, "Asia/Kolkata", EARLY_IN_INDIA)).toBe(expected);
  });
});

describe("weddings outside India", () => {
  it("counts the days where the wedding is", () => {
    expect(countdown("2027-02-13", "Europe/London", EARLY_IN_INDIA)).toBe(
      "Today is the day",
    );
    expect(countdown("2027-02-14", "Europe/London", EARLY_IN_INDIA)).toBe("1 day to go");
    expect(countdown("2027-02-13", "Pacific/Auckland", EARLY_IN_INDIA)).toBeNull();
  });

  it("follows summer time, on both sides of the equator", () => {
    expect(describeZone("Asia/Kolkata", "2027-02-14")).toBe("India (IST, GMT+5:30)");
    expect(describeZone("Europe/London", "2027-02-14")).toBe(
      "United Kingdom (GMT, GMT+0)",
    );
    expect(zoneLetters("Europe/London", "2027-07-14")).toBe("BST");
    expect(zoneLetters("America/New_York", "2027-02-14")).toBe("EST");
    expect(zoneLetters("America/New_York", "2027-07-14")).toBe("EDT");
    expect(zoneLetters("Australia/Sydney", "2027-01-14")).toBe("AEDT");
    expect(zoneLetters("Australia/Sydney", "2027-07-14")).toBe("AEST");
  });

  it.each([
    ["00:05", "12:05 AM"],
    ["10:30", "10:30 AM"],
    ["12:00", "12:00 PM"],
    ["17:30", "5:30 PM"],
  ])("writes %s as %s", (time, expected) => {
    expect(formatClockTime(time)).toBe(expected);
  });
});
