import { Collection } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { logInAction, signUpAction } from "@/app/(auth)/actions";
import { findUserByToken, logIn, signUp } from "@/modules/auth/accounts";
import { DECOY_HASH, hashPassword } from "@/modules/auth/passwords";
import { endSession } from "@/modules/auth/sessions";
import { createTestDatabase } from "./support/database";

// Stands in for the browser's cookies, which exist only inside a Next.js request.
const browser = vi.hoisted(() => new Map<string, string>());
const cookieOptions = vi.hoisted(() => ({ last: { secure: false } }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) =>
      browser.has(name) ? { name, value: browser.get(name) } : undefined,
    set: (name: string, value: string, options: { secure: boolean }) => {
      browser.set(name, value);
      cookieOptions.last = options;
    },
    delete: (name: string) => browser.delete(name),
  }),
}));

const database = createTestDatabase();
const original = Collection.prototype.deleteOne;
const HOME = "203.0.113.7";
const priya = {
  name: "Priya Sharma",
  email: "priya@example.com",
  password: "ten-letters",
};

beforeEach(async () => {
  await database.db.collection("users").deleteMany({});
  await database.db.collection("sessions").deleteMany({});
  await database.db.collection("rateLimits").deleteMany({});
  browser.clear();
});

describe("signUp", () => {
  it("creates an unverified account and logs the person in", async () => {
    const { token } = await signUp(
      { ...priya, name: " Priya Sharma ", email: " Priya@Example.com " },
      HOME,
    );
    expect(await findUserByToken(token)).toMatchObject({
      name: "Priya Sharma",
      email: "priya@example.com",
    });
    const user = await database.db.collection("users").findOne({});
    expect(user?.emailVerifiedAt).toBeNull();
  });

  it("stores the password and session token only as hashes", async () => {
    const { token } = await signUp(priya, HOME);
    const user = await database.db.collection("users").findOne({});
    const session = await database.db.collection("sessions").findOne({});
    expect(user?.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    const stored = JSON.stringify([user, session]);
    expect(stored).not.toContain(priya.password);
    expect(stored).not.toContain(token);
  });

  it("names each field that is wrong", async () => {
    await expect(
      signUp({ name: " ", email: "priya", password: "nine-char" }, HOME),
    ).rejects.toMatchObject({
      code: "INVALID_INPUT",
      fields: {
        name: expect.any(String),
        email: expect.any(String),
        password: "Use at least 10 characters",
      },
    });
    expect(await database.db.collection("users").countDocuments()).toBe(0);
  });

  it("allows one account per email, even at the same moment", async () => {
    const attempts = await Promise.allSettled([
      signUp(priya, HOME),
      signUp(
        { ...priya, email: "PRIYA@example.com", password: "another-password" },
        HOME,
      ),
    ]);
    const failed = attempts.filter((attempt) => attempt.status === "rejected");
    expect(failed).toHaveLength(1);
    expect(failed[0]?.reason).toMatchObject({ code: "CONFLICT" });
    expect(await database.db.collection("users").countDocuments()).toBe(1);
    expect(await database.db.collection("sessions").countDocuments()).toBe(1);
  });
});

describe("logIn", () => {
  it("starts a separate session that lasts 30 days", async () => {
    const first = await signUp(priya, HOME);
    const second = await logIn(
      { email: "PRIYA@example.com", password: priya.password },
      HOME,
    );
    expect(second.token).not.toBe(first.token);
    const days = (second.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeCloseTo(30, 2);
    expect(await findUserByToken(second.token)).toMatchObject({ email: priya.email });
  });

  it("gives the same error for a wrong password, unknown email and unset password", async () => {
    await signUp(priya, HOME);
    await database.db
      .collection("users")
      .insertOne({ name: "Invited", email: "invited@example.com", passwordHash: null });
    const wrong = {
      code: "INVALID_LOGIN",
      message: "That email or password isn't right. Please try again.",
      fields: undefined,
    };
    for (const input of [
      { email: priya.email, password: "wrong-password" },
      { email: priya.email, password: `${priya.password} ` },
      { email: priya.email, password: "x".repeat(5000) },
      { email: "nobody@example.com", password: priya.password },
      { email: "invited@example.com", password: priya.password },
    ]) {
      await expect(logIn(input, HOME)).rejects.toMatchObject(wrong);
    }
  });

  it("refuses input that isn't text", async () => {
    await expect(
      logIn({ email: { $ne: null }, password: { $ne: null } }, HOME),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});

describe("sessions", () => {
  it("ends only the session that logged out", async () => {
    const laptop = await signUp(priya, HOME);
    const phone = await logIn(priya, HOME);
    await endSession(laptop.token);
    expect(await findUserByToken(laptop.token)).toBeNull();
    expect(await findUserByToken(phone.token)).not.toBeNull();
  });

  it("refuses expired and unknown sessions", async () => {
    const { token } = await signUp(priya, HOME);
    await database.db
      .collection("sessions")
      .updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await findUserByToken(token)).toBeNull();
    expect(await findUserByToken("made-up")).toBeNull();
  });
});

describe("password rules", () => {
  it("refuses a password of only spaces, but keeps spaces in other passwords", async () => {
    await expect(
      signUp({ ...priya, password: " ".repeat(10) }, HOME),
    ).rejects.toMatchObject({
      code: "INVALID_INPUT",
      fields: { password: expect.any(String) },
    });
    await expect(
      signUp({ ...priya, password: "\u200B".repeat(10) }, HOME),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const password = "  two words  ";
    await signUp({ ...priya, password }, HOME);
    await logIn({ email: priya.email, password }, HOME);
    await expect(
      logIn({ email: priya.email, password: password.trim() }, HOME),
    ).rejects.toMatchObject({ code: "INVALID_LOGIN" });
  });
});

describe("wrong password limit", () => {
  const wrong = { email: priya.email, password: "wrong-password" };
  const code = (input: unknown) =>
    logIn(input, HOME).then(
      () => "OK",
      (error: { code?: string }) => error.code,
    );
  const failTimes = async (times: number, input: unknown = wrong) => {
    for (let i = 0; i < times; i++) expect(await code(input)).toBe("INVALID_LOGIN");
  };

  it("blocks an email after 5 failures, even with the right password", async () => {
    await signUp(priya, HOME);
    await failTimes(5);
    expect(await code(wrong)).toBe("TOO_MANY_REQUESTS");
    await expect(
      logIn({ ...priya, email: "PRIYA@example.com" }, HOME),
    ).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: "Too many wrong attempts. Please try again in 15 minutes.",
    });
  });

  it("treats an email without an account the same way", async () => {
    await failTimes(5);
    expect(await code(wrong)).toBe("TOO_MANY_REQUESTS");
  });

  it("doesn't block other emails", async () => {
    await signUp(priya, HOME);
    await failTimes(5, { ...wrong, email: "someone@example.com" });
    expect(await code(priya)).toBe("OK");
  });

  it("starts again after a successful login", async () => {
    await signUp(priya, HOME);
    await failTimes(4);
    expect(await code(priya)).toBe("OK");
    await failTimes(5);
    expect(await code(priya)).toBe("TOO_MANY_REQUESTS");
  });

  it("ends 15 minutes after the first failure, and more attempts don't extend it", async () => {
    await signUp(priya, HOME);
    await failTimes(5);
    const limits = database.db.collection("rateLimits");
    const before = await limits.findOne({ key: /^login:/ });
    const minutes = (before?.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeCloseTo(15, 0);
    await code(wrong);
    expect((await limits.findOne({ key: /^login:/ }))?.expiresAt).toEqual(
      before?.expiresAt,
    );

    // MongoDB may not have deleted the record yet when the time is up.
    await limits.updateOne(
      { key: /^login:/ },
      { $set: { expiresAt: new Date(Date.now() - 1) } },
    );
    await failTimes(1);
    expect(await code(priya)).toBe("OK");
  });

  it("can't be passed by sending many attempts at once", async () => {
    await signUp(priya, HOME);
    const codes = await Promise.all(Array.from({ length: 12 }, () => code(wrong)));
    expect(codes.filter((c) => c === "INVALID_LOGIN")).toHaveLength(5);
    expect(codes.filter((c) => c === "TOO_MANY_REQUESTS")).toHaveLength(7);
  });
});

describe("login limit for one address", () => {
  const OTHER = "198.51.100.4";
  const guess = (i: number, caller: string) =>
    logIn({ email: `person${i}@example.com`, password: "wrong-password" }, caller).then(
      () => "OK",
      (error: { code?: string }) => error.code,
    );

  it("stops it after 100 failures, even with a new email each time", async () => {
    await signUp(priya, OTHER);
    const codes = await Promise.all(
      Array.from({ length: 103 }, (_, i) => guess(i, HOME)),
    );
    expect(codes.filter((code) => code === "INVALID_LOGIN")).toHaveLength(100);
    expect(codes.filter((code) => code === "TOO_MANY_REQUESTS")).toHaveLength(3);
    await expect(logIn(priya, HOME)).rejects.toMatchObject({
      message:
        "Too many wrong attempts from your network. Please try again in 15 minutes.",
    });
    await logIn(priya, OTHER);
  });

  it("counts only failures, so busy shared networks aren't blocked", async () => {
    await signUp(priya, OTHER);
    await guess(1, HOME);
    for (let i = 0; i < 3; i++) await logIn(priya, HOME);
    const limit = await database.db
      .collection("rateLimits")
      .findOne({ key: `login-from:${HOME}` });
    expect(limit?.count).toBe(1);
  });
});

describe("sign-up limit", () => {
  const signUps = (count: number, caller: string) =>
    Promise.all(
      Array.from({ length: count }, (_, i) =>
        signUp({ ...priya, email: `person${i}@example.com` }, caller).then(
          () => "OK",
          (error: { code?: string }) => error.code,
        ),
      ),
    );

  it("stops one address after 20 tries, even with a new email each time", async () => {
    const codes = await signUps(23, HOME);
    expect(codes.filter((code) => code === "OK")).toHaveLength(20);
    expect(codes.filter((code) => code === "TOO_MANY_REQUESTS")).toHaveLength(3);
    expect(await database.db.collection("users").countDocuments()).toBe(20);
    await expect(signUp(priya, HOME)).rejects.toMatchObject({
      message: "Too many sign-ups from your network. Please try again in 60 minutes.",
    });
    await signUp(priya, "198.51.100.4");
  });

  it("also stops checking which emails have accounts", async () => {
    await signUp(priya, "198.51.100.4");
    const codes: unknown[] = [];
    for (let i = 0; i < 21; i++) {
      codes.push(await signUp(priya, HOME).catch((error) => error.code));
    }
    expect(codes.slice(0, 20).every((code) => code === "CONFLICT")).toBe(true);
    expect(codes[20]).toBe("TOO_MANY_REQUESTS");
  });

  it("doesn't count forms with mistakes", async () => {
    await signUp({ ...priya, email: "priya" }, HOME).catch(() => {});
    expect(await database.db.collection("rateLimits").countDocuments()).toBe(0);
  });
});

describe("decoy hash", () => {
  it("costs the same as a real password hash", async () => {
    const cost = (hash: string) => hash.split("$").slice(0, 4).join("$");
    expect(cost(DECOY_HASH)).toBe(cost(await hashPassword(priya.password)));
  });
});

describe("logging in again in the same browser", () => {
  const form = (values: Record<string, string>) => {
    const data = new FormData();
    for (const [name, value] of Object.entries(values)) data.set(name, value);
    return data;
  };
  const sessionCount = () => database.db.collection("sessions").countDocuments();

  it("ends the browser's previous session, and no other", async () => {
    await expect(signUpAction(null, form(priya))).rejects.toThrow("NEXT_REDIRECT");
    const old = browser.get("session") ?? "";
    const phone = await logIn(priya, HOME);

    await expect(logInAction(null, form(priya))).rejects.toThrow("NEXT_REDIRECT");
    const current = browser.get("session") ?? "";
    expect(current).not.toBe(old);
    expect(await findUserByToken(old)).toBeNull();
    expect(await findUserByToken(current)).not.toBeNull();
    expect(await findUserByToken(phone.token)).not.toBeNull();
    expect(await sessionCount()).toBe(2);
  });

  it("still logs the person in when ending the old session fails", async () => {
    await expect(signUpAction(null, form(priya))).rejects.toThrow("NEXT_REDIRECT");
    const old = browser.get("session");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fail = vi
      .spyOn(Collection.prototype, "deleteOne")
      .mockImplementation(async function (this: Collection, ...args) {
        if (this.collectionName === "sessions") throw new Error("connection lost");
        return original.apply(this, args);
      });
    try {
      await expect(logInAction(null, form(priya))).rejects.toThrow("NEXT_REDIRECT");
      expect(log).toHaveBeenCalledOnce();
    } finally {
      fail.mockRestore();
      log.mockRestore();
    }
    expect(browser.get("session")).not.toBe(old);
    expect(await findUserByToken(browser.get("session") ?? "")).not.toBeNull();
  });

  it.each([
    ["HTTPS://example.com", true],
    ["https://example.com", true],
    ["http://localhost:3000", false],
  ])("for %s, sets a secure cookie: %s", async (url, secure) => {
    vi.stubEnv("APP_URL", url);
    try {
      await expect(signUpAction(null, form(priya))).rejects.toThrow("NEXT_REDIRECT");
    } finally {
      vi.unstubAllEnvs();
    }
    expect(cookieOptions.last).toMatchObject({ secure, httpOnly: true, sameSite: "lax" });
  });

  it("keeps the previous session when the new login fails", async () => {
    await expect(signUpAction(null, form(priya))).rejects.toThrow("NEXT_REDIRECT");
    const old = browser.get("session") ?? "";
    const result = await logInAction(
      null,
      form({ ...priya, password: "wrong-password" }),
    );
    expect(result).toMatchObject({ ok: false, error: { code: "INVALID_LOGIN" } });
    expect(browser.get("session")).toBe(old);
    expect(await findUserByToken(old)).not.toBeNull();
  });
});
