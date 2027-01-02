import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { closeRemovalsAction } from "@/app/(team)/weddings/actions";
import {
  addMemberAction,
  correctCoupleEmailAction,
  leaveWeddingAction,
  removeMemberAction,
  resendInviteAction,
} from "@/app/(team)/weddings/[id]/team/actions";
import {
  findUserByToken,
  forgetRemovals,
  logIn,
  resetPassword,
  signUp,
} from "@/modules/auth/accounts";
import { requestPasswordReset, sendResetLink } from "@/modules/auth/accounts";
import { createTask, getTasks } from "@/modules/tasks/tasks";
import { getTeamNames } from "@/modules/team/members";
import {
  addMember,
  correctCoupleEmail,
  getRemovals,
  getTeam,
  joinWedding,
  leaveTeam,
  openInvite,
  removeMember,
  resendInvite,
} from "@/modules/team/team";
import {
  createWedding,
  getMyWeddings,
  getWedding,
  lacksOwnWedding,
} from "@/modules/weddings/weddings";
import { createTestDatabase } from "./support/database";
import { catchEmails } from "./support/emails";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const database = createTestDatabase();
const mail = catchEmails();
const collection = (name: string) => database.db.collection(name);
const PASSWORD = "ten-letters";

beforeEach(async () => {
  const names = ["users", "sessions", "authTokens", "memberships", "weddings", "tasks"];
  for (const name of [...names, "rateLimits", "emailUsage"]) {
    await collection(name).deleteMany({});
  }
});

const person = (changes: Record<string, unknown> = {}) => ({
  requestId: new ObjectId().toHexString(),
  role: "manager",
  name: "Priya Nair",
  email: "priya@example.com",
  ...changes,
});

async function account(name: string, email: string) {
  const { token } = await signUp({ name, email, password: PASSWORD }, "home");
  return (await findUserByToken(token))!.id;
}

async function wedding(creatorIs = "bride", email = "ananya@example.com") {
  const user = await account("Ananya", email);
  const { weddingId } = await createWedding(user, {
    weddingId: new ObjectId().toHexString(),
    creatorIs,
    brideName: "Ananya",
    groomName: "Kabir",
    weddingDate: null,
    city: "Udaipur",
  });
  return { user, id: new ObjectId(weddingId) };
}

/** Accepts an invite the way its page asks for. */
async function join(token = mail.lastToken(), password = PASSWORD, viewerId?: ObjectId) {
  const way = (await openInvite(token, viewerId))?.way ?? "new";
  return joinWedding({ token, password, way }, { caller: "home", viewerId });
}

async function joined(
  { user, id }: { user: ObjectId; id: ObjectId },
  changes: Record<string, unknown> = {},
) {
  await addMember(user, id, person(changes));
  return (await join()).userId;
}

const find = async (w: { user: ObjectId; id: ObjectId }, email: string) =>
  (await getTeam(w.user, w.id)).find((member) => member.email === email);

describe("adding someone", () => {
  it("invites a new person, who joins with the emailed link", async () => {
    const w = await wedding();
    const outcome = await addMember(
      w.user,
      w.id,
      person({ email: " Priya@Example.com " }),
    );
    expect(outcome).toEqual({ email: "priya@example.com", delivery: "sent" });
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]).toMatchObject({ to: "priya@example.com" });
    expect(mail.sent[0]!.text).toContain("Ananya added you as a manager");
    expect(await find(w, "priya@example.com")).toMatchObject({ status: "invited" });

    const token = mail.lastToken();
    expect(JSON.stringify(await collection("authTokens").find().toArray())).not.toContain(
      token,
    );
    expect(await openInvite(token)).toMatchObject({
      role: "manager",
      email: "priya@example.com",
      way: "new",
    });
    const { userId, session } = await join(token);
    expect((await findUserByToken(session!.token))?.email).toBe("priya@example.com");
    expect((await getMyWeddings(userId)).map(({ id }) => id)).toEqual([
      w.id.toHexString(),
    ]);
    expect(await find(w, "priya@example.com")).toMatchObject({ status: "joined" });
    expect(
      (await collection("users").findOne({ _id: userId }))?.emailVerifiedAt,
    ).toBeTruthy();
    await logIn({ email: "priya@example.com", password: PASSWORD }, "home");
  });

  it("gives an unconfirmed account nothing until its owner uses the link", async () => {
    const w = await wedding();
    const stranger = await signUp(
      { name: "Priya N", email: "priya@example.com", password: "strangers-password" },
      "home",
    );
    const strangerId = (await findUserByToken(stranger.token))!.id;
    await addMember(w.user, w.id, person());
    await expect(getWedding(strangerId, w.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(await getMyWeddings(strangerId)).toEqual([]);
    // Being added must not lock anyone out: the old password works until then.
    await logIn({ email: "priya@example.com", password: "strangers-password" }, "home");

    // Their password isn't replaced unless the page told them.
    const token = mail.lastToken();
    expect(await openInvite(token)).toMatchObject({ way: "replace" });
    await expect(
      joinWedding({ token, way: "new", password: PASSWORD }, { caller: "home" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await findUserByToken(stranger.token)).toBeTruthy();

    const { userId } = await join();
    expect(userId).toEqual(strangerId);
    expect(await findUserByToken(stranger.token)).toBeNull();
    await expect(
      logIn({ email: "priya@example.com", password: "strangers-password" }, "home"),
    ).rejects.toMatchObject({ code: "INVALID_LOGIN" });
    await getWedding(userId, w.id);
  });

  it("adds a confirmed account only once its owner accepts, with their password", async () => {
    const first = await wedding();
    const priya = await joined(first);
    const w = await wedding("family", "meera@example.com");
    await addMember(w.user, w.id, person({ role: "groom" }));
    await expect(getWedding(priya, w.id)).rejects.toMatchObject({ code: "NOT_FOUND" });

    const token = mail.lastToken();
    expect(await openInvite(token)).toMatchObject({ way: "login" });
    expect(await openInvite(token, w.user)).toMatchObject({ way: "login" });
    await expect(join(token, "a-wrong-password")).rejects.toMatchObject({
      code: "INVALID_LOGIN",
    });
    // Someone else who has the link can't pass as its owner.
    for (const way of ["ready", "new"]) {
      await expect(
        joinWedding(
          { token, way, password: PASSWORD },
          { caller: "home", viewerId: w.user },
        ),
      ).rejects.toMatchObject({ code: "CONFLICT" });
    }
    const { userId, session } = await join(token);
    expect(userId).toEqual(priya);
    expect((await findUserByToken(session!.token))?.id).toEqual(priya);
    expect(await getMyWeddings(priya)).toHaveLength(2);
  });

  it("asks for nothing more when the owner is logged in", async () => {
    const first = await wedding();
    const priya = await joined(first);
    const w = await wedding("family", "meera@example.com");
    await addMember(w.user, w.id, person());
    const token = mail.lastToken();
    expect(await openInvite(token, priya)).toMatchObject({ way: "ready" });
    // They logged in in another tab, after the page had asked for the password.
    const { userId, session } = await joinWedding(
      { token, way: "login" },
      { caller: "home", viewerId: priya },
    );
    expect([userId, session]).toEqual([priya, null]);
    await getWedding(priya, w.id);
  });

  it("keeps a confirmed couple's email correctable until they accept", async () => {
    const first = await wedding();
    const stranger = await joined(first);
    const w = await wedding("family", "meera@example.com");
    await addMember(w.user, w.id, person({ role: "groom" }));
    const wrong = mail.lastToken();
    const id = new ObjectId((await find(w, "priya@example.com"))!.id);
    await correctCoupleEmail(w.user, w.id, id, {
      opened: "priya@example.com",
      email: "kabir@example.com",
    });
    expect(await openInvite(wrong, stranger)).toBeNull();
    expect((await getTeam(w.user, w.id)).map((one) => one.email)).not.toContain(
      "priya@example.com",
    );
  });

  it("notices when an account was confirmed while its page was open", async () => {
    const first = await wedding();
    const second = await wedding("family", "meera@example.com");
    await addMember(second.user, second.id, person());
    const later = mail.lastToken();
    await joined(first);
    await expect(
      joinWedding(
        { token: later, way: "new", password: "another-password" },
        { caller: "home" },
      ),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await logIn({ email: "priya@example.com", password: PASSWORD }, "home");
    await join(later);
  });

  it("doesn't show whether an email has an account, or whose it is", async () => {
    const first = await wedding();
    await joined(first);
    const w = await wedding("family", "meera@example.com");
    const [known, unknown] = [person({ name: "x" }), person({ email: "no@example.com" })];
    expect(await addMember(w.user, w.id, known)).toEqual({
      email: known.email,
      delivery: "sent",
    });
    expect(await addMember(w.user, w.id, unknown)).toEqual({
      email: unknown.email,
      delivery: "sent",
    });
    expect(await find(w, known.email)).toMatchObject({ name: "x", status: "invited" });
    expect(await getTeamNames(w.user, w.id)).toContain("x");
    expect(JSON.stringify(mail.sent.at(-2))).not.toContain("Priya");
  });

  it("adds and emails once when the same form arrives twice", async () => {
    const w = await wedding();
    const form = person();
    await addMember(w.user, w.id, form);
    expect(await addMember(w.user, w.id, form)).toMatchObject({ delivery: "sent" });
    expect(mail.sent).toHaveLength(1);
    await expect(
      addMember(w.user, w.id, { ...form, email: "other@example.com" }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("refuses someone already in the team, and a second bride or groom", async () => {
    const w = await wedding();
    await addMember(w.user, w.id, person({ role: "groom", email: "kabir@example.com" }));
    for (const form of [
      person({ email: "KABIR@example.com" }),
      person({ email: "ananya@example.com" }),
      person({ role: "groom" }),
      person({ role: "bride" }),
    ]) {
      await expect(addMember(w.user, w.id, form)).rejects.toMatchObject({
        code: "CONFLICT",
      });
    }
    expect(await getTeam(w.user, w.id)).toHaveLength(2);
  });

  it("lets only one of two grooms in at the same moment", async () => {
    const w = await wedding();
    const results = await Promise.allSettled(
      ["one@example.com", "two@example.com"].map((email) =>
        addMember(w.user, w.id, person({ role: "groom", email })),
      ),
    );
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(await getTeam(w.user, w.id)).toHaveLength(2);
  });

  it("refuses names that look empty and wrong emails and roles", async () => {
    const w = await wedding();
    await expect(
      addMember(w.user, w.id, person({ name: "\u200B", email: "x", role: "viewer" })),
    ).rejects.toMatchObject({
      fields: { name: "Fill this in", email: expect.any(String), role: "Choose a role" },
    });
  });

  it("says when the email didn't go out, and keeps no link for it", async () => {
    const w = await wedding();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mail.resend.status = 403;
    expect(await addMember(w.user, w.id, person())).toMatchObject({ delivery: "failed" });
    expect(await find(w, "priya@example.com")).toMatchObject({ status: "unsent" });
    expect(await collection("authTokens").countDocuments()).toBe(0);
    expect(JSON.stringify(log.mock.calls)).not.toContain("priya@example.com");
    log.mockRestore();

    mail.resend.status = 200;
    const { id } = (await find(w, "priya@example.com"))!;
    await resendInvite(w.user, w.id, new ObjectId(id));
    expect(await find(w, "priya@example.com")).toMatchObject({ status: "invited" });
    await join();
  });
});

describe("an email that got no answer", () => {
  it("keeps its link, because it may have arrived", async () => {
    const w = await wedding();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mail.resend.next = ["lost", { status: 409, name: "concurrent_idempotent_requests" }];
    expect(await addMember(w.user, w.id, person())).toMatchObject({ delivery: "unsure" });
    expect(await find(w, "priya@example.com")).toMatchObject({ status: "invited" });
    await join();
    log.mockRestore();
  });
});

describe("links", () => {
  it("work once, only for 7 days, and only as an invite", async () => {
    const w = await wedding();
    await addMember(w.user, w.id, person());
    const token = mail.lastToken();
    const { expiresAt } = (await collection("authTokens").findOne({}))!;
    expect((expiresAt.getTime() - Date.now()) / 86_400_000).toBeCloseTo(7, 2);
    await expect(resetPassword({ token, password: PASSWORD })).rejects.toMatchObject({
      code: "LINK_EXPIRED",
    });
    await collection("authTokens").updateMany(
      {},
      { $set: { expiresAt: new Date(Date.now() - 1) } },
    );
    expect(await openInvite(token)).toBeNull();
    await expect(join(token)).rejects.toMatchObject({ code: "LINK_EXPIRED" });
    await collection("authTokens").updateMany({}, { $set: { expiresAt } });

    await expect(join(token, "short")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const tries = await Promise.allSettled([join(token), join(token)]);
    expect(tries.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    await expect(join(token)).rejects.toMatchObject({ code: "LINK_EXPIRED" });
    expect(await openInvite({ $ne: null })).toBeNull();
  });

  it("all end once the person joined, also the earlier ones", async () => {
    const w = await wedding();
    await addMember(w.user, w.id, person());
    const first = mail.lastToken();
    const { id } = (await find(w, "priya@example.com"))!;
    await resendInvite(w.user, w.id, new ObjectId(id));
    expect(mail.lastToken()).not.toBe(first);
    await join(first);
    await expect(join()).rejects.toMatchObject({ code: "LINK_EXPIRED" });
    await expect(resendInvite(w.user, w.id, new ObjectId(id))).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });
});

describe("correcting the bride's or groom's email", () => {
  const groom = { role: "groom", name: "Kabir", email: "wrong@example.com" };

  it("ends the old link and sends a new one, until they join", async () => {
    const w = await wedding();
    await addMember(w.user, w.id, person(groom));
    const old = mail.lastToken();
    const id = new ObjectId((await find(w, groom.email))!.id);
    const change = { opened: groom.email, email: "kabir@example.com" };
    await correctCoupleEmail(w.user, w.id, id, change);
    expect(await openInvite(old)).toBeNull();
    // The same form again, after its first answer got lost.
    await correctCoupleEmail(w.user, w.id, id, change);
    expect(mail.sent).toHaveLength(2);
    await expect(
      correctCoupleEmail(w.user, w.id, id, { ...change, email: "third@example.com" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const { userId } = await join();
    await expect(
      correctCoupleEmail(w.user, w.id, userId, {
        opened: "kabir@example.com",
        email: "x@example.com",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("isn't possible for managers, or with an email already in the team", async () => {
    const w = await wedding();
    await addMember(w.user, w.id, person());
    await addMember(w.user, w.id, person(groom));
    const manager = new ObjectId((await find(w, "priya@example.com"))!.id);
    const kabir = new ObjectId((await find(w, groom.email))!.id);
    await expect(
      correctCoupleEmail(w.user, w.id, manager, {
        opened: "priya@example.com",
        email: "x@example.com",
      }),
    ).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    await expect(
      correctCoupleEmail(w.user, w.id, kabir, {
        opened: groom.email,
        email: "priya@example.com",
      }),
    ).rejects.toMatchObject({ fields: { email: expect.any(String) } });
    expect(await find(w, groom.email)).toMatchObject({ status: "invited" });
  });
});

describe("removing someone", () => {
  it("ends access at once and stops an unused invite", async () => {
    const w = await wedding();
    const priya = await joined(w);
    await getWedding(priya, w.id);
    await removeMember(w.user, w.id, priya);
    await expect(getWedding(priya, w.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await removeMember(w.user, w.id, priya); // a second click

    await addMember(w.user, w.id, person({ email: "ravi@example.com" }));
    const token = mail.lastToken();
    const { id } = (await find(w, "ravi@example.com"))!;
    await removeMember(w.user, w.id, new ObjectId(id));
    await expect(join(token)).rejects.toMatchObject({ code: "LINK_EXPIRED" });
  });

  it("tells the person, until they close the message or are back in the team", async () => {
    const w = await wedding();
    const other = await wedding("family", "meera@example.com");
    const priya = await joined(w);
    expect(await getRemovals(priya)).toEqual([]);
    await removeMember(w.user, w.id, priya);
    const removal = {
      weddingId: w.id.toHexString(),
      couple: { brideName: "Ananya", groomName: "Kabir" },
    };
    expect(await getRemovals(priya)).toEqual([removal]);
    await joined(other);
    expect(await getRemovals(priya)).toEqual([removal]);
    await joined(w);
    expect(await getRemovals(priya)).toEqual([]);

    await removeMember(w.user, w.id, priya);
    await forgetRemovals(priya, [w.id]);
    expect(await getRemovals(priya)).toEqual([]);
    await leaveTeam(priya, other.id); // their own choice, so there is nothing to tell
    expect(await getRemovals(priya)).toEqual([]);
  });

  it("never removes an invited couple or the last person who can manage the wedding", async () => {
    const w = await wedding("family", "meera@example.com");
    await addMember(w.user, w.id, person({ role: "bride", email: "a@example.com" }));
    const bride = new ObjectId((await find(w, "a@example.com"))!.id);
    await joined(w);
    for (const id of [bride, w.user]) {
      await expect(removeMember(w.user, w.id, id)).rejects.toMatchObject({
        code: "CONFLICT",
      });
    }
    expect(await find(w, "meera@example.com")).toMatchObject({ canRemove: false });
    await joined(w, { role: "admin", email: "ravi@example.com" });
    expect(await find(w, "meera@example.com")).toMatchObject({
      canRemove: true,
      isCreator: true,
    });
    expect(await find(w, "ravi@example.com")).toMatchObject({ isCreator: false });
    await removeMember(w.user, w.id, w.user);
  });

  it("lets managers and admins leave by themselves, but nobody who is needed", async () => {
    const w = await wedding("family", "meera@example.com");
    const priya = await joined(w);
    const groom = { role: "groom", name: "Kabir", email: "kabir@example.com" };
    await expect(leaveTeam(w.user, w.id)).rejects.toMatchObject({ code: "CONFLICT" });
    const kabir = await joined(w, groom);
    await expect(leaveTeam(kabir, w.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await leaveTeam(new ObjectId(), w.id); // a stranger changes nothing
    await leaveTeam(priya, w.id);
    await leaveTeam(priya, w.id); // a second click
    await expect(getWedding(priya, w.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await leaveTeam(w.user, w.id);
    expect(await getTeam(kabir, w.id)).toHaveLength(1);
  });

  it("can't leave a wedding without anyone when two admins remove each other", async () => {
    const w = await wedding("family", "meera@example.com");
    const ravi = await joined(w, { role: "admin", email: "ravi@example.com" });
    const asha = await joined(w, { role: "admin", email: "asha@example.com" });
    await leaveTeam(w.user, w.id);
    const results = await Promise.allSettled([
      removeMember(asha, w.id, ravi),
      removeMember(ravi, w.id, asha),
    ]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(await collection("memberships").countDocuments({ weddingId: w.id })).toBe(1);
  });

  it("lets only the wedding's creator remove a wrong groom, and never the creator", async () => {
    const w = await wedding("family", "meera@example.com");
    const groom = { role: "groom", name: "Kabir", email: "wrong@example.com" };
    await addMember(w.user, w.id, person(groom));
    const invited = new ObjectId((await find(w, groom.email))!.id);
    await expect(removeMember(w.user, w.id, invited)).rejects.toMatchObject({
      message: expect.stringContaining("Correct their email"),
    });
    const wrong = (await join()).userId;
    const ravi = await joined(w, { role: "admin", email: "ravi@example.com" });
    for (const [by, who] of [
      [ravi, wrong],
      [ravi, w.user],
      [wrong, w.user],
      [wrong, wrong],
    ] as const) {
      await expect(removeMember(by, w.id, who)).rejects.toMatchObject({
        code: "CONFLICT",
      });
      const row = (await getTeam(by, w.id)).find(({ id }) => who.equals(id));
      expect(row).toMatchObject({ canRemove: false });
    }
    expect(await find(w, groom.email)).toMatchObject({ canRemove: true });
    await removeMember(w.user, w.id, wrong);
    await expect(getWedding(wrong, w.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await getRemovals(wrong)).toHaveLength(1);
    const right = await joined(w, { ...groom, email: "kabir@example.com" });
    await getWedding(right, w.id);
  });
});

describe("who may do it", () => {
  it("refuses managers, invited people and other weddings", async () => {
    const w = await wedding();
    const priya = await joined(w);
    const other = await wedding("bride", "other@example.com");
    await addMember(w.user, w.id, person({ email: "ravi@example.com" }));
    const ravi = new ObjectId((await find(w, "ravi@example.com"))!.id);
    for (const [user, code] of [
      [priya, "NOT_ALLOWED"],
      [ravi, "NOT_FOUND"],
      [other.user, "NOT_FOUND"],
    ] as const) {
      for (const attempt of [
        () => getTeam(user, w.id),
        () => addMember(user, w.id, person({ email: "x@example.com" })),
        () => resendInvite(user, w.id, ravi),
        () =>
          correctCoupleEmail(user, w.id, ravi, { opened: "", email: "x@example.com" }),
        () => removeMember(user, w.id, ravi),
      ]) {
        await expect(attempt()).rejects.toMatchObject({ code });
      }
    }
    await expect(resendInvite(other.user, other.id, ravi)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await removeMember(other.user, other.id, ravi);
    expect(await getTeam(w.user, w.id)).toHaveLength(3);
  });

  it("asks people who aren't logged in to log in", async () => {
    const id = new ObjectId().toHexString();
    for (const result of [
      await addMemberAction(id, person()),
      await resendInviteAction(id, id),
      await correctCoupleEmailAction(id, id, {}),
      await removeMemberAction(id, id),
      await leaveWeddingAction(id),
      await closeRemovalsAction([id]),
    ]) {
      expect(result).toMatchObject({ error: { code: "NOT_LOGGED_IN" } });
    }
  });
});

describe("a wedding of one's own", () => {
  const own = () => ({
    weddingId: new ObjectId().toHexString(),
    creatorIs: "bride",
    brideName: "Priya",
    groomName: "Arjun",
    weddingDate: null,
    city: "Kochi",
  });

  it("can be created once, also by someone in another family's team", async () => {
    const w = await wedding();
    const priya = await joined(w);
    expect(lacksOwnWedding(await getMyWeddings(priya))).toBe(true);
    await createWedding(priya, own());
    expect(lacksOwnWedding(await getMyWeddings(priya))).toBe(false);
    expect(await getMyWeddings(priya)).toHaveLength(2);
    await expect(createWedding(priya, own())).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("isn't offered to a bride or groom whose family created it", async () => {
    const w = await wedding("family", "meera@example.com");
    const kabir = await joined(w, { role: "groom", email: "kabir@example.com" });
    expect(lacksOwnWedding(await getMyWeddings(kabir))).toBe(false);
    expect(lacksOwnWedding(await getMyWeddings(w.user))).toBe(false);
  });
});

describe("invite limits", () => {
  it("don't count invites that were refused or couldn't be sent", async () => {
    const w = await wedding();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mail.resend.status = 403;
    await addMember(w.user, w.id, person());
    const id = new ObjectId((await find(w, "priya@example.com"))!.id);
    for (let i = 0; i < 6; i++) await resendInvite(w.user, w.id, id);
    for (let i = 0; i < 6; i++) {
      await addMember(w.user, w.id, person()).catch(() => {}); // already invited
    }
    log.mockRestore();
    mail.resend.status = 200;
    for (let i = 0; i < 5; i++) await resendInvite(w.user, w.id, id);
    await expect(resendInvite(w.user, w.id, id)).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });

  it("stops many invites to one address, from any wedding", async () => {
    const w = await wedding();
    const other = await wedding("bride", "other@example.com");
    await addMember(w.user, w.id, person());
    await addMember(other.user, other.id, person());
    const id = new ObjectId((await find(w, "priya@example.com"))!.id);
    for (let i = 0; i < 3; i++) await resendInvite(w.user, w.id, id);
    await expect(resendInvite(w.user, w.id, id)).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: expect.stringContaining("24 hours"),
    });
    expect(mail.sent).toHaveLength(5);
  });

  it("stops one person after 20 invites in an hour", async () => {
    const w = await wedding();
    for (let i = 0; i < 20; i++) {
      await addMember(w.user, w.id, person({ email: `p${i}@example.com` }));
    }
    await expect(
      addMember(w.user, w.id, person({ email: "last@example.com" })),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });
});

describe("tasks", () => {
  const assign = (w: { user: ObjectId; id: ObjectId }, assignee: string) =>
    createTask(w.user, w.id, {
      taskId: new ObjectId().toHexString(),
      title: "Book the band",
      assignee,
      dueDate: null,
      eventId: null,
      status: "todo",
    });
  const stored = () => collection("tasks").findOne({});

  it("can go to an invited person, and follow them to their own account", async () => {
    const w = await wedding();
    const priya = await account("Priya R. Nair", "priya@example.com");
    await addMember(w.user, w.id, person());
    expect(await getTeamNames(w.user, w.id)).toEqual(["Ananya", "Priya Nair"]);
    await assign(w, "priya nair");
    await join();
    expect((await stored())?.assignee).toEqual({ userId: priya, name: "Priya R. Nair" });
    expect(await getTeamNames(w.user, w.id)).toEqual(["Ananya", "Priya R. Nair"]);
  });

  it("keep the name of someone who was removed, as a plain name", async () => {
    const w = await wedding();
    const priya = await joined(w);
    await assign(w, "Priya Nair");
    await removeMember(w.user, w.id, priya);
    expect((await stored())?.assignee).toEqual({ userId: null, name: "Priya Nair" });
    expect((await getTasks(w.user, w.id))[0]?.assignee).toBe("Priya Nair");
    expect(await getTeamNames(w.user, w.id)).toEqual(["Ananya"]);
  });
});

it("lets an invited person who never signed up ask for a reset without an email", async () => {
  const w = await wedding();
  await addMember(w.user, w.id, person());
  await sendResetLink(await requestPasswordReset({ email: "priya@example.com" }, "home"));
  expect(mail.sent).toHaveLength(1);
});
