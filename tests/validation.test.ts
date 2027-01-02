import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { utcToIndianDateTime } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { objectId } from "@/lib/ids";
import { formatPaise } from "@/lib/money";
import {
  calendarDay,
  indianDateTime,
  optionalText,
  paise,
  parseInput,
  text,
} from "@/lib/validation";

const accepts = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;

describe("input formats", () => {
  it("turns ID text into an ObjectId", () => {
    const id = new ObjectId();
    expect(objectId.parse(id.toHexString()).equals(id)).toBe(true);
    for (const bad of ["", "abc", "twelve-bytes", 12, { $ne: null }]) {
      expect(accepts(objectId, bad)).toBe(false);
    }
  });

  it("accepts only whole paise above 0", () => {
    expect(paise.parse(150000)).toBe(150000);
    for (const bad of [0, -1, 10.5, NaN, Infinity, "100"]) {
      expect(accepts(paise, bad)).toBe(false);
    }
  });

  it("accepts only real calendar days", () => {
    expect(calendarDay.parse("2028-02-29")).toBe("2028-02-29");
    for (const bad of ["2027-02-29", "2027-02-30", "2027-13-01", "14-02-2027", ""]) {
      expect(accepts(calendarDay, bad)).toBe(false);
    }
  });

  it("turns Indian time into UTC and back, across midnight", () => {
    const date = indianDateTime.parse("2027-02-14T02:30");
    expect(date.toISOString()).toBe("2027-02-13T21:00:00.000Z");
    expect(utcToIndianDateTime(date)).toBe("2027-02-14T02:30");
    for (const bad of [
      "2027-02-30T10:30",
      "2027-02-14T24:00",
      "2027-02-14",
      "",
      "T10:30",
    ]) {
      expect(accepts(indianDateTime, bad)).toBe(false);
    }
  });

  it("trims text and applies its limit", () => {
    expect(text(5).parse("  Nair ")).toBe("Nair");
    expect(accepts(text(5), "   ")).toBe(false);
    expect(accepts(text(5), "abcdef")).toBe(false);
    expect(optionalText(5).parse("  ")).toBeNull();
    expect(optionalText(5).parse(undefined)).toBeNull();
    expect(accepts(optionalText(5), "abcdef")).toBe(false);
  });
});

describe("messages for missing values", () => {
  it.each([
    [calendarDay, "Enter a valid date"],
    [indianDateTime, "Enter a valid date and time"],
    [objectId, "This ID isn’t valid"],
    [paise, "Enter a valid amount"],
    [text(5), "Fill this in"],
  ])("uses plain words (%#)", (schema, message) => {
    expect(schema.safeParse(undefined).error?.issues[0]?.message).toBe(message);
  });

  it("uses plain words for the wrong type of optional text", () => {
    expect(optionalText(5).safeParse(5).error?.issues[0]?.message).toBe("Enter text");
  });
});

describe("parseInput", () => {
  it("reports one message for each wrong field", () => {
    const schema = z.object({ name: text(10), amount: paise, day: calendarDay });
    try {
      parseInput(schema, { amount: 0, day: "2027-02-14" });
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({
        code: "INVALID_INPUT",
        fields: { name: "Fill this in", amount: "Enter an amount more than ₹0" },
      });
    }
  });
});

describe("formatPaise", () => {
  it("uses Indian grouping and hides empty paise", () => {
    expect(formatPaise(150000)).toBe("₹1,500");
    expect(formatPaise(12345678900)).toBe("₹12,34,56,789");
    expect(formatPaise(150050)).toBe("₹1,500.50");
  });
});

describe("invisible characters", () => {
  const invisible = [
    ["zero-width spaces", "\u200B\u200B"],
    ["joiners", "\u200C\u200D"],
    ["byte order mark and word joiner", "\uFEFF\u2060"],
    ["soft hyphen", "\u00AD"],
    ["direction marks", "\u200E\u202E"],
    ["Hangul filler", "\u3164"],
    ["blank Braille pattern", "\u2800"],
    ["a mix with ordinary spaces", " \u200B \u200B "],
  ];

  it.each(invisible)("counts %s as empty", (_, value) => {
    expect(accepts(text(50), value)).toBe(false);
    expect(optionalText(50).parse(value)).toBeNull();
  });

  it("keeps names whole, including joiners that Indian scripts need", () => {
    for (const name of [
      "Priya Sharma",
      "\u0D28\u0D3E\u0D30\u0D3E\u0D2F\u0D23\u0D28\u0D4D\u200D", // Malayalam, ends in a joiner
      "\u0930\u0915\u094D\u200D\u0937\u093E", // Hindi, joiner inside
      "\u0645\u06CC\u200C\u0646\u0627", // Urdu letters with a non-joiner
      "\u{1F469}\u200D\u2764\uFE0F\u200D\u{1F468}", // emoji joined together
      "7",
    ]) {
      expect(text(50).parse(name)).toBe(name);
      expect(optionalText(50).parse(name)).toBe(name);
    }
  });
});

describe("getEnv", () => {
  const APP_URL = "http://localhost:3000";

  it.each([
    "mongodb://127.0.0.1:27018",
    "mongodb://127.0.0.1:27018/",
    "mongodb+srv://cluster.example.mongodb.net/?retryWrites=true",
  ])("requires a database name: %s", (MONGODB_URI) => {
    expect(() => getEnv({ MONGODB_URI, APP_URL })).toThrow("MONGODB_URI");
  });

  it("accepts an address with a database name", () => {
    const MONGODB_URI = "mongodb+srv://u:p@cluster.example.mongodb.net/wedding_desk?w=1";
    expect(getEnv({ MONGODB_URI, APP_URL }).MONGODB_URI).toBe(MONGODB_URI);
  });

  it("requires https in production, except on this computer", () => {
    const MONGODB_URI = "mongodb://127.0.0.1:27018/wedding_desk_dev";
    const read = (url: string, NODE_ENV: string) =>
      getEnv({ MONGODB_URI, APP_URL: url, NODE_ENV });
    expect(() => read("http://example.com", "production")).toThrow("https://");
    expect(() => read("http://localhost.example.com", "production")).toThrow("https://");
    for (const url of ["https://example.com", "HTTPS://example.com", APP_URL]) {
      expect(() => read(url, "production")).not.toThrow();
    }
    expect(() => read("http://example.com", "development")).not.toThrow();
  });

  it("names a wrong setting without showing its value", () => {
    const read = () =>
      getEnv({ MONGODB_URI: "secret-value", APP_URL: "http://localhost" });
    expect(read).toThrow("MONGODB_URI");
    expect(read).not.toThrow("secret-value");
  });
});
