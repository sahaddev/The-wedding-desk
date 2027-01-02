import { createHmac } from "node:crypto";
import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as runJob } from "@/app/api/jobs/email/route";
import { POST as receiveReport } from "@/app/api/webhooks/resend/route";
import { addDays, formatDayAndMonth, indianToday } from "@/lib/dates";
import { isEmail } from "@/lib/email-address";
import { invitationEmail, reminderEmail } from "@/modules/email/family-messages";
import { isFromResend, readLostEmail, REPORT_TAG } from "@/modules/email/reports";
import { createEvent, deleteEvent } from "@/modules/events/events";
import { sendDueReminders, sendInvitation } from "@/modules/invitations/emails";
import {
  createInvitation,
  getInvitation,
  replaceInvitationLink,
  updateInvitation,
} from "@/modules/invitations/invitations";
import type { Invitation } from "@/modules/invitations/types";
import { createWedding } from "@/modules/weddings/weddings";
import { createTestDatabase } from "./support/database";
import { catchEmails } from "./support/emails";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const database = createTestDatabase();
const { sent, resend } = catchEmails();
const invitations = () => database.db.collection("invitations");

const DAY = addDays(indianToday(), 98);
/** When the reminders for an event on DAY start. */
const REMINDER_DAY = addDays(DAY, -2);
/** A moment in India, where these weddings are. */
const at = (day: string, time: string) => new Date(`${day}T${time}:00+05:30`);
const NINE = at(REMINDER_DAY, "09:00");

beforeEach(async () => {
  await Promise.all(
    ["events", "weddings", "memberships", "invitations", "rateLimits", "emailUsage"].map(
      (name) => database.db.collection(name).deleteMany({}),
    ),
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
});

let phones = 0; // a wedding can have each number once

const event = (changes: Record<string, unknown> = {}) => ({
  eventId: new ObjectId().toHexString(),
  type: "custom",
  name: "Sangeet",
  day: DAY,
  startTime: "18:00",
  endTime: "23:00",
  venue: "Rose Hall",
  mapUrl: "https://maps.app.goo.gl/AbC123",
  notes: "Pay the DJ in cash",
  ...changes,
});

/** A wedding with a manager, a Sangeet on DAY and a Reception the day after. */
async function team() {
  const { weddingId } = await createWedding(new ObjectId(), {
    weddingId: new ObjectId().toHexString(),
    creatorIs: "bride",
    brideName: "Ananya",
    groomName: "Kabir",
    weddingDate: addDays(DAY, 2),
    city: "Kochi",
  });
  const user = new ObjectId();
  const wedding = new ObjectId(weddingId);
  await database.db
    .collection("memberships")
    .insertOne({ weddingId: wedding, userId: user, roles: ["manager"] });
  const addEvent = async (changes: Record<string, unknown> = {}) =>
    (await createEvent(user, wedding, event(changes))).eventId;
  const sangeet = await addEvent();
  const reception = await addEvent({
    name: "Reception",
    day: addDays(DAY, 1),
    startTime: null,
    endTime: null,
    venue: null,
    mapUrl: null,
  });
  const add = (changes: Record<string, unknown> = {}) =>
    createInvitation(user, wedding, {
      invitationId: new ObjectId().toHexString(),
      familyName: "Nair family",
      phone: `98765 ${10_000 + phones++}`,
      email: "nair@example.com",
      eventIds: [sangeet],
      ...changes,
    });
  const read = (family: Invitation) =>
    getInvitation(user, wedding, new ObjectId(family.id));
  const update = (family: Invitation, changes: Record<string, unknown>) => {
    const { familyName, phone, email, eventIds } = family;
    const opened = { familyName, phone, email, eventIds };
    return updateInvitation(user, wedding, new ObjectId(family.id), {
      ...opened,
      opened,
      seenReplies: [],
      ...changes,
    });
  };
  /** Sends from a page that shows `family`. */
  const mail = (
    family: Invitation,
    options?: Parameters<typeof sendInvitation>[4],
    by = user,
  ) =>
    sendInvitation(
      by,
      wedding,
      new ObjectId(family.id),
      { email: family.email, version: family.emailStatus.version },
      options,
    );
  return { user, wedding, addEvent, sangeet, reception, add, read, update, mail };
}

const lastKey = () => sent.at(-1)!.tags![0]!.value;

describe("a family's email address", () => {
  it("is optional, and saved in small letters", async () => {
    const { add } = await team();
    expect((await add({ email: " Nair@Example.com " })).email).toBe("nair@example.com");
    const without = await add({ email: "" });
    expect(without.email).toBeNull();
    expect(without.emailStatus.state).toBe("no_address");
  });

  it("refuses something that isn't an address", async () => {
    const { add } = await team();
    await expect(add({ email: "nair@example" })).rejects.toMatchObject({
      code: "INVALID_INPUT",
      fields: { email: "Enter a valid email address" },
    });
    expect(isEmail("nair@example")).toBe(false);
    expect(isEmail("nair@example.com")).toBe(true);
  });

  it("can be the same for two families", async () => {
    const { add, mail } = await team();
    await mail(await add());
    await mail(await add({ familyName: "Menon family" }));
    expect(sent).toHaveLength(2);
  });
});

describe("an invitation email", () => {
  it("goes out only when the team sends it, with the private link", async () => {
    const { add, read, mail } = await team();
    const family = await add();
    expect(sent).toHaveLength(0);
    expect(family.emailStatus.state).toBe("not_sent");

    expect((await mail(family)).outcome).toBe("sent");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: "nair@example.com",
      subject: "Ananya & Kabir invite you to their wedding",
    });
    expect(sent[0]!.text).toContain(family.link);
    expect(sent[0]!.text).toContain("Sangeet");
    expect(sent[0]!.text).not.toContain("Reception");
    expect(JSON.stringify(sent)).not.toContain("DJ");
    expect((await read(family)).emailStatus).toMatchObject({
      state: "sent",
      sentOn: indianToday(),
    });
  });

  it("isn't sent twice by two clicks or two people at once", async () => {
    const { add, mail } = await team();
    const family = await add();
    const results = await Promise.allSettled([mail(family), mail(family), mail(family)]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    await expect(mail(family)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(sent).toHaveLength(1);
  });

  it("can be sent again from a fresh page, as a new email", async () => {
    const { add, read, mail } = await team();
    const family = await add();
    await mail(family);
    await mail(await read(family));
    expect(sent).toHaveLength(2);
    expect(new Set(resend.keys).size).toBe(2);
  });

  it("refuses people who may not manage invitations", async () => {
    const { add, mail, wedding } = await team();
    const family = await add();
    await expect(mail(family, undefined, new ObjectId())).rejects.toThrow();
    const vendor = new ObjectId();
    await database.db
      .collection("memberships")
      .insertOne({ weddingId: wedding, userId: vendor, roles: ["photographer"] });
    await expect(mail(family, undefined, vendor)).rejects.toThrow();
    expect(sent).toHaveLength(0);
  });

  it("can't reach a family of another wedding", async () => {
    const mine = await team();
    const other = await team();
    const family = await other.add();
    await expect(mine.mail(family)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(sent).toHaveLength(0);
  });

  it("isn't sent to an address that was changed meanwhile", async () => {
    const { add, read, update, mail } = await team();
    const family = await add();
    await update(family, { email: "menon@example.com" });
    await expect(mail(family)).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await mail(await read(family))).outcome).toBe("sent");
    expect(sent.map(({ to }) => to)).toEqual(["menon@example.com"]);
  });

  it("counts as not sent after a new address or a new link", async () => {
    const { user, wedding, add, read, update, mail } = await team();
    const family = await add();
    await mail(family);
    await update(await read(family), { email: "menon@example.com" });
    expect((await read(family)).emailStatus.state).toBe("not_sent");
    await mail(await read(family));
    expect((await read(family)).emailStatus.state).toBe("sent");
    await replaceInvitationLink(user, wedding, new ObjectId(family.id), {
      link: family.link,
    });
    const fresh = await read(family);
    expect(fresh.link).not.toBe(family.link);
    expect(fresh.emailStatus.state).toBe("not_sent");
    await mail(fresh);
    expect(sent.at(-1)!.text).toContain(fresh.link);
  });

  it("needs an event", async () => {
    const { user, wedding, sangeet, add, read, mail } = await team();
    const family = await add();
    await deleteEvent(user, wedding, new ObjectId(sangeet), {
      replies: 0,
    } as never).catch(() => invitations().updateOne({}, { $set: { eventIds: [] } }));
    await expect(mail(await read(family))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(sent).toHaveLength(0);
  });

  it("shows a refused email as failed, and sends the next try as a new one", async () => {
    const { add, read, mail } = await team();
    const family = await add();
    resend.status = 422;
    expect((await mail(family)).outcome).toBe("failed");
    expect((await read(family)).emailStatus.state).toBe("failed");
    resend.status = 200;
    expect((await mail(await read(family))).outcome).toBe("sent");
    expect(sent).toHaveLength(1);
  });

  it("gives back a version that works for trying again", async () => {
    const { add, mail } = await team();
    const family = await add();
    resend.status = 422;
    const { version } = await mail(family);
    resend.status = 200;
    const again = { ...family, emailStatus: { ...family.emailStatus, version } };
    expect((await mail(again)).outcome).toBe("sent");
  });

  it("uses the same key after an answer that never came", async () => {
    const { add, read, mail } = await team();
    const family = await add();
    resend.isDown = true;
    expect((await mail(family)).outcome).toBe("unsure");
    expect((await read(family)).emailStatus).toMatchObject({
      state: "unsure",
      isRetrySafe: true,
    });
    resend.isDown = false;
    expect((await mail(await read(family))).outcome).toBe("sent");
    expect(new Set(resend.keys).size).toBe(1);

    // Resend forgets a key after a day, so then it has to be a new one.
    await invitations().updateOne(
      {},
      {
        $set: {
          "invitationEmail.status": "unsure",
          "invitationEmail.keyUsedAt": new Date(Date.now() - 25 * 60 * 60_000),
        },
      },
    );
    const old = await read(family);
    expect(old.emailStatus).toMatchObject({ state: "unsure", isRetrySafe: false });
    await expect(mail(old, { isRound: true })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(sent).toHaveLength(1);
    await mail(old); // the team's own choice, after a warning
    expect(new Set(resend.keys).size).toBe(2);
  });

  it("stays unsure when a second try is refused", async () => {
    const { add, read, mail } = await team();
    const family = await add();
    resend.next = ["lost", { status: 422, name: "validation_error" }];
    expect((await mail(family)).outcome).toBe("unsure");
    resend.next = [{ status: 422, name: "validation_error" }];
    expect((await mail(await read(family), { isRound: true })).outcome).toBe("unsure");
    expect((await mail(await read(family))).outcome).toBe("sent");
    expect(new Set(resend.keys).size).toBe(1);
  });

  it("knows that an email went out when Resend says the key was used", async () => {
    const { add, read, mail } = await team();
    const family = await add();
    resend.next = [{ status: 409, name: "invalid_idempotent_request" }];
    expect((await mail(family)).outcome).toBe("sent");
    expect((await read(family)).emailStatus.state).toBe("sent");
  });

  it("can be tried again when the server stopped halfway", async () => {
    const { add, read, mail } = await team();
    const family = await add();
    await mail(family);
    const stopped = (minutes: number) =>
      invitations().updateOne(
        {},
        {
          $set: {
            "invitationEmail.status": "sending",
            "invitationEmail.updatedAt": new Date(Date.now() - minutes * 60_000),
          },
        },
      );
    await stopped(1);
    expect((await read(family)).emailStatus.state).toBe("sending");
    await expect(mail(await read(family))).rejects.toMatchObject({ code: "CONFLICT" });
    await stopped(5);
    expect((await read(family)).emailStatus.state).toBe("unsure");
    expect((await mail(await read(family))).outcome).toBe("sent");
    expect(new Set(resend.keys).size).toBe(1);
  });

  it("stops at its share of the day's emails, and leaves the rest as they were", async () => {
    vi.stubEnv("EMAIL_DAILY_LIMIT", "5");
    const { add, read, mail } = await team();
    for (let count = 0; count < 3; count++) {
      await mail(await add({ email: `family${count}@example.com` }));
    }
    const fourth = await add({ email: "family3@example.com" });
    expect((await mail(fourth)).outcome).toBe("limit");
    expect((await read(fourth)).emailStatus.state).toBe("not_sent");
    expect(sent).toHaveLength(3);
  });

  it.each([
    ["daily_quota_exceeded", "limit"],
    ["monthly_quota_exceeded", "month_limit"],
  ])("says that a limit is reached for Resend's %s", async (name, outcome) => {
    const { add, read, mail } = await team();
    const family = await add();
    resend.next = [{ status: 429, name }];
    expect((await mail(family)).outcome).toBe(outcome);
    expect((await read(family)).emailStatus.state).toBe("not_sent");
  });

  it("protects one inbox from too many", async () => {
    const { add, read, mail } = await team();
    const family = await add();
    for (let count = 0; count < 5; count++) await mail(await read(family));
    await expect(mail(await read(family))).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    expect(sent).toHaveLength(5);
  });

  it("isn't sent for real outside the live site", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("EMAIL_TEST_RECIPIENTS", "*");
    const { add, mail } = await team();
    expect((await mail(await add())).outcome).toBe("failed");
    expect(resend.keys).toHaveLength(0);
  });
});

describe("reminders", () => {
  it("go out at 9 AM, 2 days before each event", async () => {
    const { add, read, sangeet, reception } = await team();
    const family = await add({ eventIds: [sangeet, reception] });
    expect(family.reminders[0]!.text).toMatch(
      new RegExp(`^Goes out \\w+ ${formatDayAndMonth(REMINDER_DAY)}, 9 AM$`),
    );
    await sendDueReminders(at(REMINDER_DAY, "08:59"));
    expect(sent).toHaveLength(0);

    expect(await sendDueReminders(NINE)).toMatchObject({ sent: 1, failed: 0 });
    expect(sent[0]).toMatchObject({
      to: "nair@example.com",
      subject: "Sangeet is in 2 days: Ananya & Kabir’s wedding",
    });
    expect(sent[0]!.text).toContain("You haven’t replied yet");
    expect(sent[0]!.text).toContain(family.link);
    expect((await read(family)).reminders[0]!.text).toBe("Sent");

    await sendDueReminders(at(addDays(REMINDER_DAY, 1), "09:00"));
    expect(sent.map(({ subject }) => subject.split(" ")[0])).toEqual([
      "Sangeet",
      "Reception",
    ]);
  });

  it("go out once, however often the job runs", async () => {
    const { add } = await team();
    await add();
    await Promise.all([sendDueReminders(NINE), sendDueReminders(NINE)]);
    await sendDueReminders(at(REMINDER_DAY, "09:15"));
    expect(sent).toHaveLength(1);
  });

  it("catch up later that day, but not after midnight", async () => {
    const { add } = await team();
    await add();
    await sendDueReminders(at(addDays(REMINDER_DAY, 1), "00:00"));
    expect(sent).toHaveLength(0);
    await sendDueReminders(at(REMINDER_DAY, "23:59"));
    expect(sent).toHaveLength(1);
  });

  it.each([
    // 9 AM in New York and in Auckland, which is a different day in UTC.
    ["America/New_York", "-05:00", "-04:00"],
    ["Pacific/Auckland", "+13:00", "+12:00"],
  ])("follow the clock in %s", async (timeZone, ...offsets) => {
    const { add } = await team();
    await database.db.collection("weddings").updateOne({}, { $set: { timeZone } });
    await add();
    const local = (time: string) =>
      offsets
        .map((offset) => new Date(`${REMINDER_DAY}T${time}:00${offset}`))
        .find(
          (date) =>
            new Intl.DateTimeFormat("en-GB", {
              timeZone,
              hour: "2-digit",
              minute: "2-digit",
            }).format(date) === time,
        )!;
    await sendDueReminders(local("08:45"));
    expect(sent).toHaveLength(0);
    await sendDueReminders(local("09:00"));
    expect(sent).toHaveLength(1);
  });

  it("skip a family that was added to the event after 9 AM that day", async () => {
    const { add } = await team();
    const added = async (when: Date) => {
      const family = await add();
      await invitations().updateOne(
        { _id: new ObjectId(family.id) },
        { $set: { "eventsAdded.0.addedAt": when } },
      );
      return family;
    };
    await added(at(REMINDER_DAY, "08:59"));
    await added(at(REMINDER_DAY, "09:00"));
    await sendDueReminders(at(REMINDER_DAY, "09:15"));
    expect(sent).toHaveLength(1);
  });

  it("skip families without an address or not invited to the event", async () => {
    const { add, reception } = await team();
    await add({ email: null });
    await add({ eventIds: [reception] });
    await sendDueReminders(NINE);
    expect(sent).toHaveLength(0);
  });

  it("go out again when the event moves to another day", async () => {
    const { sangeet, add } = await team();
    await add();
    await sendDueReminders(NINE);
    await database.db
      .collection("events")
      .updateOne({ _id: new ObjectId(sangeet) }, { $set: { day: addDays(DAY, 5) } });
    await sendDueReminders(at(REMINDER_DAY, "10:00"));
    expect(sent).toHaveLength(1);
    await sendDueReminders(at(addDays(REMINDER_DAY, 5), "09:00"));
    expect(sent).toHaveLength(2);
    expect(new Set(resend.keys).size).toBe(2);
  });

  it("say what the family replied", async () => {
    const { add, sangeet } = await team();
    await add();
    await invitations().updateOne(
      {},
      {
        $set: {
          replies: [
            {
              eventId: new ObjectId(sangeet),
              status: "coming",
              headcount: 4,
              repliedAt: new Date(),
            },
          ],
        },
      },
    );
    await sendDueReminders(NINE);
    expect(sent[0]!.text).toContain("You said: 4 people coming");
    expect(sent[0]!.text).toContain("See details or change your reply");
  });

  it("are tried again after a failure, with the same key and not forever", async () => {
    const { add, read } = await team();
    const family = await add();
    resend.status = 500;
    for (let run = 0; run < 7; run++) await sendDueReminders(NINE);
    expect(new Set(resend.keys).size).toBe(1);
    expect(resend.keys).toHaveLength(10); // 5 tries, each with one more request
    expect((await read(family)).reminders[0]!.text).toBe("Couldn’t send");
    resend.status = 200;
    await invitations().updateOne({}, { $set: { "reminders.0.attempts": 4 } });
    await sendDueReminders(NINE);
    expect(sent).toHaveLength(1);
  });

  it("are tried again in the right place of a family's list", async () => {
    const { add, sangeet, reception, addEvent } = await team();
    const haldi = await addEvent({ name: "Haldi", day: addDays(DAY, 3) });
    for (const eventIds of [
      [haldi, reception, sangeet],
      [sangeet, haldi, reception],
    ]) {
      await invitations().deleteMany({});
      sent.length = 0;
      await add({ eventIds });
      // An older reminder, which has to stay as it is.
      const other = {
        id: new ObjectId(),
        eventId: new ObjectId(haldi),
        day: DAY,
        to: "nair@example.com",
        status: "sent",
        attempts: 1,
        updatedAt: new Date(0),
      };
      await invitations().updateOne({}, { $set: { reminders: [other] } });
      resend.next = [{ status: 422, name: "validation_error" }];
      await sendDueReminders(NINE);
      resend.next = [{ status: 422, name: "validation_error" }];
      await sendDueReminders(NINE);
      const { reminders } = (await invitations().findOne({}))!;
      expect(reminders).toHaveLength(2);
      expect(reminders[0]).toEqual(other);
      expect(reminders[1]).toMatchObject({ status: "failed", attempts: 2 });
      await sendDueReminders(NINE);
      await sendDueReminders(NINE);
      expect(sent).toHaveLength(1);
      const after = (await invitations().findOne({}))!;
      expect(after.reminders[1]).toMatchObject({ status: "sent", attempts: 3 });
    }
  });

  it.each(["unsure", "lost", "sent"])(
    "go to a corrected address after the first was %s",
    async (status) => {
      const { add, read, update } = await team();
      const family = await add({ email: "wrong@example.com" });
      if (status === "unsure") resend.next = ["lost", "lost"];
      await sendDueReminders(NINE);
      if (status === "lost") {
        vi.stubEnv("RESEND_WEBHOOK_SECRET", SECRET);
        await receiveReport(signed(report("email.bounced", lastKey())));
      }
      sent.length = 0;
      const first = resend.keys[0];
      await update(family, { email: "nair@example.com" });
      await sendDueReminders(NINE);
      await sendDueReminders(NINE);
      expect(sent.map(({ to }) => to)).toEqual(["nair@example.com"]);
      expect(resend.keys.at(-1)).not.toBe(first);
      expect((await read(family)).reminders[0]!.text).toBe("Sent");

      // A late report about the first address says nothing about the new one.
      vi.stubEnv("RESEND_WEBHOOK_SECRET", SECRET);
      await receiveReport(signed(report("email.bounced", first!)));
      expect((await read(family)).reminders[0]!.text).toBe("Sent");
    },
  );

  it.each([
    ["moves", { day: addDays(DAY, 7) }, 1],
    ["changes its venue", { venue: "Lotus Hall" }, 2],
  ])("notice when the event %s during a run", async (_, changes, count) => {
    const { add, sangeet } = await team();
    await add();
    await add({ email: "menon@example.com" });
    const answer = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const response = await answer(url, init);
      await database.db
        .collection("events")
        .updateOne({ _id: new ObjectId(sangeet) }, { $set: changes });
      return response;
    });
    await sendDueReminders(NINE);
    expect(sent).toHaveLength(count);
    expect(sent[0]!.text).toContain("Rose Hall");
    if (count === 2) expect(sent[1]!.text).toContain("Lotus Hall");
  });

  it("wait when the month's emails are used up, without using up their tries", async () => {
    const { add } = await team();
    await add();
    const full = { status: 429, name: "monthly_quota_exceeded" };
    for (let run = 0; run < 7; run++) {
      resend.next = [full];
      expect(await sendDueReminders(NINE)).toMatchObject({ isLimitReached: true });
    }
    const { reminders } = (await invitations().findOne({}))!;
    expect(reminders).toMatchObject([{ status: "waiting", attempts: 0 }]);
    expect(await sendDueReminders(NINE)).toMatchObject({ sent: 1 });
  });

  it("have room left after a day full of invitations, and wait at their own limit", async () => {
    vi.stubEnv("EMAIL_DAILY_LIMIT", "10");
    const { add, mail } = await team();
    const families = [];
    for (let count = 0; count < 7; count++) {
      families.push(await add({ email: `family${count}@example.com` }));
    }
    for (const family of families) await mail(family);
    expect(sent).toHaveLength(6);
    expect(await sendDueReminders(NINE)).toMatchObject({ sent: 3, isLimitReached: true });
    await database.db.collection("emailUsage").deleteMany({});
    expect(await sendDueReminders(at(REMINDER_DAY, "12:00"))).toMatchObject({ sent: 4 });
    expect(sent).toHaveLength(13);
  });

  it("stop when the time is up, and go on in the next run", async () => {
    const { add } = await team();
    await add();
    await sendDueReminders(NINE, Date.now() - 1);
    expect(sent).toHaveLength(0);
    await sendDueReminders(NINE);
    expect(sent).toHaveLength(1);
  });
});

const SECRET = `whsec_${Buffer.from("a-secret-for-the-tests").toString("base64")}`;

function signed(body: string, secret = SECRET, when = Date.now()) {
  const id = "msg_1";
  const timestamp = String(Math.floor(when / 1000));
  const key = Buffer.from(secret.slice(6), "base64");
  const signature = createHmac("sha256", key)
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64");
  return new Request("http://localhost:3000/api/webhooks/resend", {
    method: "POST",
    body,
    headers: {
      "svix-id": id,
      "svix-timestamp": timestamp,
      "svix-signature": `v1,${signature}`,
    },
  });
}

const report = (type: string, key: string) =>
  JSON.stringify({ type, data: { email_id: "1", tags: { [REPORT_TAG]: key } } });

describe("Resend's reports", () => {
  it("are checked as Svix describes", () => {
    const headers = new Headers({
      "svix-id": "msg_loFOjxBNrRLzqYUf",
      "svix-timestamp": "1731705121",
      "svix-signature": "v1,rAvfW3dJ/X/qxhsaXPOyyCGmRKsaKWcsNccKXlIktD0=",
    });
    const body = '{"event_type":"ping","data":{"success":true}}';
    const secret = "whsec_plJ3nmyCDGBKInavdOK15jsl";
    const then = new Date(1731705121_000);
    expect(isFromResend(headers, body, secret, then)).toBe(true);
    expect(isFromResend(headers, `${body} `, secret, then)).toBe(false);
    expect(isFromResend(headers, body, secret)).toBe(false); // too old
    expect(isFromResend(new Headers(), body, secret, then)).toBe(false);
  });

  it("show a bounced invitation as not sent", async () => {
    vi.stubEnv("RESEND_WEBHOOK_SECRET", SECRET);
    const { add, read, mail } = await team();
    const family = await add();
    await mail(family);
    const key = lastKey();
    expect((await receiveReport(signed(report("email.delivered", key)))).status).toBe(
      200,
    );
    expect((await read(family)).emailStatus.state).toBe("sent");
    expect((await receiveReport(signed(report("email.bounced", key)))).status).toBe(200);
    expect((await read(family)).emailStatus.state).toBe("failed");

    // A late report about the first email says nothing about the second.
    await mail(await read(family));
    await receiveReport(signed(report("email.bounced", key)));
    expect((await read(family)).emailStatus.state).toBe("sent");
  });

  it("show a bounced reminder, which isn't tried again", async () => {
    vi.stubEnv("RESEND_WEBHOOK_SECRET", SECRET);
    const { add, read } = await team();
    const family = await add();
    await sendDueReminders(NINE);
    await receiveReport(signed(report("email.bounced", lastKey())));
    expect((await read(family)).reminders[0]!.text).toBe("Couldn’t send");
    await sendDueReminders(NINE);
    expect(sent).toHaveLength(1);
  });

  it("are refused with a wrong signature or without a secret", async () => {
    const { add, read, mail } = await team();
    const family = await add();
    await mail(family);
    const body = report("email.bounced", lastKey());
    vi.stubEnv("RESEND_WEBHOOK_SECRET", "");
    expect((await receiveReport(signed(body))).ok).toBe(false);
    vi.stubEnv("RESEND_WEBHOOK_SECRET", SECRET);
    const wrong = `whsec_${Buffer.from("another-secret-altogether").toString("base64")}`;
    expect((await receiveReport(signed(body, wrong))).ok).toBe(false);
    expect((await read(family)).emailStatus.state).toBe("sent");
  });

  it("are ignored when they are about something else", () => {
    expect(readLostEmail("not json")).toBeNull();
    expect(readLostEmail('{"type":"email.bounced","data":{}}')).toBeNull();
    expect(readLostEmail(report("email.opened", "x"))).toBeNull();
    expect(readLostEmail(report("email.suppressed", "x"))).toBe("x");
  });
});

describe("the reminder job", () => {
  const call = (authorization?: string) =>
    runJob(
      new Request("http://localhost:3000/api/jobs/email", {
        method: "POST",
        headers: authorization ? { authorization } : {},
      }),
    );

  it("runs only with the right secret", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).ok).toBe(false);
    vi.stubEnv("CRON_SECRET", "a-long-secret-for-tests");
    expect((await call()).status).toBe(403);
    expect((await call("Bearer something-else")).status).toBe(403);
    expect((await call("Bearer a-long-secret-for-tests")).status).toBe(200);
  });
});

describe("the emails' text", () => {
  const family = {
    to: "a@example.com",
    familyName: "<b>Nair</b>",
    couple: { brideName: "Ananya", groomName: "<i>Kabir</i>" },
    token: "t".repeat(43),
  };
  const details = {
    name: "<script>",
    day: "2027-02-12",
    startTime: "18:30",
    zone: null,
    venue: null,
    mapUrl: 'https://maps.example.com/?a="1"&b=2',
  };

  it("can't be used to put HTML in an email", () => {
    for (const { html } of [
      invitationEmail(family, [details], true),
      reminderEmail(family, details, null),
    ]) {
      expect(html).not.toMatch(/<script>|<b>|<i>|="1"/);
    }
  });

  it("says when and where, also when that isn't decided", () => {
    const { text } = invitationEmail(
      family,
      [details, { ...details, name: "Haldi", day: null, startTime: null }],
      true,
    );
    expect(text).toContain("Friday 12 February 2027, 6:30 PM");
    expect(text).toContain("Venue to be decided");
    expect(text).toContain("Date to be decided");
    expect(text).toContain("See your invitation and reply");
    expect(invitationEmail(family, [details], false).text).not.toContain("and reply");
  });
});
