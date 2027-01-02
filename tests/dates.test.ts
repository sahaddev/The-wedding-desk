import { describe, expect, it } from "vitest";
import {
  countdown,
  formatClockTime,
  formatDay,
  formatDayWithWeekday,
  formatTimes,
  indianToday,
  latestWeddingDay,
  nowIn,
  splitTimeLeft,
  weddingDaySpan,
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

  it("knows the time where the wedding is, also at midnight", () => {
    expect(nowIn("Asia/Kolkata", EARLY_IN_INDIA)).toBe("2027-02-14T05:00");
    expect(nowIn("Europe/London", new Date("2027-02-14T00:00:00Z"))).toBe(
      "2027-02-14T00:00",
    );
  });

  it("says when an event ends the next day", () => {
    expect(formatTimes("18:00", "22:00")).toBe("6:00 PM to 10:00 PM");
    expect(formatTimes("18:00", "01:00")).toBe("6:00 PM to 1:00 AM (next\u00A0day)");
    expect(formatTimes("18:00", "01:00", "IST")).toBe(
      "6:00 PM to 1:00 AM IST (next\u00A0day)",
    );
    expect(formatTimes("18:00", null, "IST")).toBe("6:00 PM IST");
    expect(formatTimes(null, null, "IST")).toBeNull();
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

describe("the wedding day that a countdown uses", () => {
  it.each([
    ["Asia/Kolkata", "2027-02-13T18:30:00Z", 24],
    ["America/New_York", "2027-02-14T05:00:00Z", 24],
    ["Pacific/Auckland", "2027-02-13T11:00:00Z", 24],
  ] as const)("starts at midnight in %s", (zone, start, hours) => {
    const { startsAt, endsAt } = weddingDaySpan("2027-02-14", zone);
    expect(new Date(startsAt)).toEqual(new Date(start));
    expect((endsAt - startsAt) / 3_600_000).toBe(hours);
  });

  it("knows a day when the clocks change", () => {
    const { startsAt, endsAt } = weddingDaySpan("2027-03-14", "America/New_York");
    expect(new Date(startsAt)).toEqual(new Date("2027-03-14T05:00:00Z"));
    expect((endsAt - startsAt) / 3_600_000).toBe(23);
  });

  it("splits the time left, and counts a minute that has started", () => {
    const minute = 60_000;
    expect(splitTimeLeft((45 * 1440 + 6 * 60 + 20) * minute)).toEqual({
      days: 45,
      hours: 6,
      minutes: 20,
    });
    expect(splitTimeLeft(1)).toEqual({ days: 0, hours: 0, minutes: 1 });
    expect(splitTimeLeft(59.5 * minute)).toEqual({ days: 0, hours: 1, minutes: 0 });
  });
});
