import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getEmailSettings } from "@/lib/env";
import { mayEmail, sendEmail } from "@/modules/email/email";
import { EMAIL_COLORS, inviteEmail, resetEmail } from "@/modules/email/messages";
import { keepForDeveloper, listKeptEmails } from "@/modules/email/outbox";
import { createTestDatabase } from "./support/database";
import { catchEmails } from "./support/emails";

const database = createTestDatabase();
const mail = catchEmails();
const TOKEN = "t".repeat(43);
const message = () => resetEmail("priya@example.com", TOKEN);
const usage = async () =>
  (await database.db.collection("emailUsage").findOne({}))?.sentCount;

beforeEach(() => database.db.collection("emailUsage").deleteMany({}));

describe("who gets real email", () => {
  it("is everyone from the live site, and only approved addresses elsewhere", () => {
    const EMAIL_TEST_RECIPIENTS = "me@example.com, Two@example.com";
    expect(mayEmail("x@example.com", { VERCEL_ENV: "production" })).toBe(true);
    for (const env of [{}, { VERCEL_ENV: "preview" }, { NODE_ENV: "production" }]) {
      expect(mayEmail("x@example.com", { ...env, EMAIL_TEST_RECIPIENTS })).toBe(false);
      expect(mayEmail("two@example.com", { ...env, EMAIL_TEST_RECIPIENTS })).toBe(true);
      expect(mayEmail("", env)).toBe(false);
    }
  });

  it("is everyone with * too, but only on a developer's computer", () => {
    const EMAIL_TEST_RECIPIENTS = "*";
    const development = { NODE_ENV: "development", EMAIL_TEST_RECIPIENTS };
    expect(mayEmail("x@example.com", development)).toBe(true);
    expect(mayEmail("", development)).toBe(false);
    for (const env of [
      { NODE_ENV: "test" },
      { NODE_ENV: "production", VERCEL_ENV: "preview" },
      { NODE_ENV: "development", VERCEL_ENV: "development" },
    ]) {
      expect(mayEmail("x@example.com", { ...env, EMAIL_TEST_RECIPIENTS })).toBe(false);
    }
  });

  it("refuses other addresses outside development", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    await expect(sendEmail(message())).rejects.toThrow("Refused");
    expect(mail.sent).toHaveLength(0);
  });
});

describe("the development page's emails", () => {
  it("exist only in development", async () => {
    expect(() => keepForDeveloper(message())).toThrow("Refused");
    for (const mode of ["production", "test"]) {
      vi.stubEnv("NODE_ENV", mode);
      await sendEmail(message());
      expect(listKeptEmails()).toEqual([]);
    }
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL_ENV", "");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    mail.sent.length = 0;
    expect(await sendEmail(message())).toBe("kept");
    expect(mail.sent).toHaveLength(0);
    expect(listKeptEmails()).toMatchObject([{ delivery: "kept" }]);
    vi.stubEnv("EMAIL_TEST_RECIPIENTS", message().to);
    expect(await sendEmail(message())).toBe("sent");
    expect(listKeptEmails()).toMatchObject([{ delivery: "sent" }, { delivery: "kept" }]);
    expect(JSON.stringify(log.mock.calls)).not.toContain(TOKEN);
    log.mockRestore();
    vi.stubEnv("NODE_ENV", "production");
    expect(listKeptEmails()).toEqual([]);
  });
});

describe("sending", () => {
  it("tries again once with the same key, so nothing is sent twice", async () => {
    mail.resend.isDown = true;
    await expect(sendEmail(message())).rejects.toThrow("no answer");
    expect(mail.resend.keys).toHaveLength(2);
    expect(new Set(mail.resend.keys).size).toBe(1);
  });

  it("counts an email whose first try got no answer, whatever comes next", async () => {
    mail.resend.next = ["lost", { status: 409, name: "concurrent_idempotent_requests" }];
    await expect(sendEmail(message())).rejects.toMatchObject({ mayHaveArrived: true });
    expect(await usage()).toBe(1);
    mail.resend.status = 422;
    await expect(sendEmail(message())).rejects.toMatchObject({ mayHaveArrived: false });
    expect(await usage()).toBe(1);
  });

  it("waits when it sends too fast, but not when the quota is used up", async () => {
    const tooFast = { status: 429, name: "rate_limit_exceeded" };
    mail.resend.next = [tooFast, tooFast];
    await sendEmail(message());
    expect(mail.sent).toHaveLength(1);
    expect(new Set(mail.resend.keys).size).toBe(1);
    mail.resend.keys = [];
    mail.resend.next = [{ status: 429, name: "daily_quota_exceeded" }];
    await expect(sendEmail(message())).rejects.toThrow("daily_quota_exceeded");
    expect(mail.resend.keys).toHaveLength(1);
    mail.resend.next = Array(9).fill(tooFast);
    await expect(sendEmail(message())).rejects.toMatchObject({ mayHaveArrived: false });
  });

  it("stops at the daily limit and doesn't count refused emails", async () => {
    vi.stubEnv("EMAIL_DAILY_LIMIT", "2");
    mail.resend.status = 422;
    await expect(sendEmail(message())).rejects.toThrow("validation_error");
    expect(await usage()).toBe(0);
    mail.resend.status = 200;
    const tries = await Promise.allSettled([1, 2, 3, 4].map(() => sendEmail(message())));
    expect(tries.filter(({ status }) => status === "fulfilled")).toHaveLength(2);
    expect(await usage()).toBe(2);
  });

  it("needs a sender on the live site", () => {
    const RESEND_API_KEY = "key";
    expect(getEmailSettings({ RESEND_API_KEY }).EMAIL_FROM).toContain("resend.dev");
    expect(() => getEmailSettings({ RESEND_API_KEY, VERCEL_ENV: "production" })).toThrow(
      "EMAIL_FROM",
    );
  });
});

describe("messages", () => {
  it("shows names as plain text, never as code or a link", () => {
    const { html, subject } = inviteEmail(
      {
        to: "x@example.com",
        role: "manager",
        inviter: "<b>evil.com</b>\nhttps://evil.com",
        couple: { brideName: "A\r\nBcc: x", groomName: "K" },
      },
      TOKEN,
    );
    expect(html).not.toContain("<b>");
    expect(html).not.toContain("evil.com");
    expect(subject).not.toMatch(/[\r\n]/);
  });

  it("uses only the site's own colours", () => {
    const css = readFileSync("src/themes/colors.css", "utf8");
    for (const color of Object.values(EMAIL_COLORS)) expect(css).toContain(color);
  });
});
