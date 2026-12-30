import { beforeEach, describe, expect, it, vi } from "vitest";
import { withTransaction } from "@/lib/db/client";
import {
  canResetPassword,
  checkLogin,
  findUserByToken,
  logIn,
  requestPasswordReset,
  resetPassword,
  sendResetLink,
  signUp,
  startLogin,
} from "@/modules/auth/accounts";
import { createTestDatabase } from "./support/database";
import { catchEmails } from "./support/emails";

const database = createTestDatabase();
const mail = catchEmails();
const priya = { name: "Priya", email: "priya@example.com", password: "ten-letters" };
const NEW = "a-new-password";

beforeEach(async () => {
  for (const name of ["users", "sessions", "authTokens", "rateLimits", "emailUsage"]) {
    await database.db.collection(name).deleteMany({});
  }
});

const ask = async (email = priya.email, caller = "home") =>
  sendResetLink(await requestPasswordReset({ email }, caller));

describe("forgotten password", () => {
  it("saves the new password, confirms the email and ends the other sessions", async () => {
    const phone = await signUp(priya, "home");
    await ask(" PRIYA@example.com ");
    const token = mail.lastToken();
    expect(await canResetPassword(token)).toBe(true);
    const session = await resetPassword({ token, password: NEW });
    expect(await findUserByToken(phone.token)).toBeNull();
    expect(await findUserByToken(session.token)).toMatchObject({ email: priya.email });
    await expect(logIn(priya, "home")).rejects.toMatchObject({ code: "INVALID_LOGIN" });
    await logIn({ ...priya, password: NEW }, "home");
    const user = await database.db.collection("users").findOne({});
    expect(user?.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it("gives the same answer for an unknown email, and sends nothing", async () => {
    await signUp(priya, "home");
    const known = await requestPasswordReset({ email: priya.email }, "home");
    const unknown = await requestPasswordReset({ email: "nobody@example.com" }, "home");
    expect([known, unknown]).toEqual([priya.email, "nobody@example.com"]);
    await sendResetLink(unknown);
    expect(mail.sent).toHaveLength(0);
  });

  it("has links that work once, and only for 1 hour", async () => {
    await signUp(priya, "home");
    await ask();
    const first = mail.lastToken();
    const tokens = database.db.collection("authTokens");
    const minutes =
      ((await tokens.findOne({}))!.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeCloseTo(60, 0);
    await ask();
    await expect(
      resetPassword({ token: first, password: "short" }),
    ).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    await resetPassword({ token: first, password: NEW });
    for (const token of [first, mail.lastToken(), "made-up"]) {
      await expect(resetPassword({ token, password: NEW })).rejects.toMatchObject({
        code: "LINK_EXPIRED",
      });
    }
    await ask();
    await tokens.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1) } });
    expect(await canResetPassword(mail.lastToken())).toBe(false);
  });

  it("is limited in the same way with and without an account", async () => {
    await signUp(priya, "home");
    for (const email of [priya.email, "nobody@example.com"]) {
      for (let i = 0; i < 3; i++) await ask(email);
      await expect(ask(email)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    }
    for (let i = 0; i < 12; i++) await ask(`p${i}@example.com`);
    await expect(ask("last@example.com")).rejects.toMatchObject({
      message: expect.stringContaining("from your network"),
    });
    await ask("last@example.com", "elsewhere");
  });

  it("lets someone in who had used up their tries", async () => {
    await signUp(priya, "home");
    for (let i = 0; i < 6; i++) {
      await logIn({ ...priya, password: "wrong" }, "home").catch(() => {});
    }
    await ask();
    await resetPassword({ token: mail.lastToken(), password: NEW });
    await logIn({ ...priya, password: NEW }, "home");
  });

  it("keeps a link whose email may have arrived", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await signUp(priya, "home");
    mail.resend.next = ["lost", "lost"];
    await ask();
    await resetPassword({ token: mail.lastToken(), password: NEW });
    log.mockRestore();
  });

  it("doesn't let a login with the old password through while it is replaced", async () => {
    await signUp(priya, "home");
    const old = await checkLogin(priya, "home");
    await ask();
    const kept = await resetPassword({ token: mail.lastToken(), password: NEW });
    await expect(
      withTransaction((transaction) => startLogin(old, transaction)),
    ).rejects.toMatchObject({ code: "INVALID_LOGIN" });
    expect(await database.db.collection("sessions").countDocuments()).toBe(1);

    // Really at the same moment, in whatever order they end.
    await ask();
    const token = mail.lastToken();
    const checked = await checkLogin({ ...priya, password: NEW }, "home");
    const [session] = await Promise.all([
      resetPassword({ token, password: "the-third-password" }),
      ...[1, 2, 3].map(() =>
        withTransaction((transaction) => startLogin(checked, transaction)).catch(
          () => {},
        ),
      ),
    ]);
    expect(await database.db.collection("sessions").countDocuments()).toBe(1);
    expect(await findUserByToken(session.token)).toBeTruthy();
    expect(await findUserByToken(kept.token)).toBeNull();
  });

  it("stays quiet when the email can't be sent", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await signUp(priya, "home");
    mail.resend.status = 403;
    await ask();
    expect(await database.db.collection("authTokens").countDocuments()).toBe(0);
    expect(JSON.stringify(log.mock.calls)).not.toContain(priya.email);
    log.mockRestore();
  });
});
