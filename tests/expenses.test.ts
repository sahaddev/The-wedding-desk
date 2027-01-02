import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createExpenseAction,
  deleteExpenseAction,
  getLatestExpenseAction,
  updateExpenseAction,
} from "@/app/(team)/weddings/[id]/expenses/actions";
import { spellCategory, spelledByOthers } from "@/lib/categories";
import { indianToday } from "@/lib/dates";
import { paiseToText, readRupees } from "@/lib/money";
import { paymentDay } from "@/lib/validation";
import {
  createExpense,
  deleteExpense,
  getExpense,
  getExpenseChoices,
  getExpenses,
  getExpenseSummary,
  updateExpense,
} from "@/modules/expenses/expenses";
import { groupByMonth, totalByCategory } from "@/modules/expenses/types";
import type { Role } from "@/modules/team/memberships";
import { createVendor, getVendorChoices } from "@/modules/vendors/vendors";
import { createWedding } from "@/modules/weddings/weddings";
import { createTestDatabase } from "./support/database";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const database = createTestDatabase();
const collection = (name: string) => database.db.collection(name);
const expenses = () => collection("expenses");

const inDays = (days: number) => indianToday(new Date(Date.now() + days * 86_400_000));

const PAID = {
  amountPaise: 60_000_00,
  category: "Decoration",
  date: inDays(-2),
  note: "Advance for the mandap",
};
const form = (changes: Record<string, unknown> = {}) => ({
  ...PAID,
  expenseId: new ObjectId().toHexString(),
  ...changes,
});

/** A wedding, with one person in its team. */
async function team(roles: Role[] = ["admin"]) {
  const { weddingId } = await createWedding(new ObjectId(), {
    weddingId: new ObjectId().toHexString(),
    creatorIs: "family",
    brideName: "Ananya",
    groomName: "Kabir",
    weddingDate: null,
    city: "Udaipur",
  });
  const wedding = new ObjectId(weddingId);
  const join = async (roles: Role[]) => {
    const userId = new ObjectId();
    await collection("memberships").insertOne({ weddingId: wedding, userId, roles });
    return userId;
  };
  const user = await join(roles);
  const add = async (changes?: Record<string, unknown>) =>
    new ObjectId((await createExpense(user, wedding, form(changes))).expenseId);
  return { user, wedding, add, join };
}

beforeEach(async () => {
  const names = ["expenses", "vendors", "weddings", "memberships"];
  await Promise.all(names.map((name) => collection(name).deleteMany({})));
});

describe("amounts", () => {
  it.each([
    ["1,25,000", 1_25_000_00],
    ["125,000", 1_25_000_00],
    ["₹ 60000", 60_000_00],
    ["Rs. 500", 500_00],
    ["60000/-", 60_000_00],
    ["₹1,25,000 /-", 1_25_000_00],
    ["99.5", 99_50],
    ["0.07", 7],
    ["0", 0],
  ])("reads %j", (typed, paise) => expect(readRupees(typed)).toBe(paise));

  it.each([
    "",
    "1,25",
    "12,34,5",
    "1.234",
    "-5",
    "5k",
    "1e5",
    "1..2",
    "60000/",
    "/-",
    ",500",
    "५००",
  ])("doesn't guess at %j", (typed) => expect(readRupees(typed)).toBeNull());

  it("shows what it can read back", () => {
    expect(paiseToText(1_25_000_00)).toBe("1,25,000");
    expect(paiseToText(99_50)).toBe("99.50");
    for (const paise of [1, 99_50, 60_000_00, 10_00_00_000_00]) {
      expect(readRupees(paiseToText(paise))).toBe(paise);
    }
  });
});

describe("adding an expense", () => {
  it("saves it for this wedding, with the person who added it", async () => {
    const { user, wedding, add } = await team();
    const id = await add({ note: "  " });
    expect(await expenses().findOne()).toMatchObject({
      _id: id,
      weddingId: wedding,
      ...PAID,
      note: null,
      createdBy: user,
    });
  });

  it.each([
    [{ amountPaise: 0 }, { amountPaise: "Enter an amount more than ₹0" }],
    [{ amountPaise: -100 }, { amountPaise: "Enter an amount more than ₹0" }],
    [{ amountPaise: 10.5 }, { amountPaise: "Enter a valid amount" }],
    [{ amountPaise: null }, { amountPaise: "Enter a valid amount" }],
    [{ amountPaise: 100_00_00_001_00 }, { amountPaise: "Enter ₹1,00,00,00,000 or less" }],
    [{ amountPaise: 1e21 }, { amountPaise: "Enter ₹1,00,00,00,000 or less" }],
    [{ category: " " }, { category: "Fill this in" }],
    [{ category: "x".repeat(41) }, { category: "Use 40 characters or fewer" }],
    [{ date: "" }, { date: "Enter a valid date" }],
    [{ date: inDays(2) }, { date: "Choose today or an earlier date" }],
    [{ date: "0206-12-28" }, { date: "Choose a date within the last 5 years" }],
  ])("refuses %j and saves nothing", async (changes, fields) => {
    const { add } = await team();
    await expect(add(changes)).rejects.toMatchObject({ code: "INVALID_INPUT", fields });
    expect(await expenses().countDocuments()).toBe(0);
  });

  it("counts a payment once when the same form arrives more than once", async () => {
    const { user, wedding } = await team();
    const sent = form();
    await Promise.all([1, 2, 3].map(() => createExpense(user, wedding, sent)));
    expect(await getExpenses(user, wedding)).toHaveLength(1);
    await expect(
      createExpense(user, wedding, { ...sent, amountPaise: 1 }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("asks before adding the same payment again", async () => {
    const { user, wedding, add } = await team();
    await add();
    const same = form({ note: "advance for the  mandap" });
    expect(await createExpense(user, wedding, same)).toMatchObject({ isRepeat: true });
    expect(await getExpenses(user, wedding)).toHaveLength(1);
    const again = { ...same, again: true };
    for (const sent of [again, again]) {
      expect(await createExpense(user, wedding, sent)).toMatchObject({ isRepeat: false });
    }
    expect(await getExpenses(user, wedding)).toHaveLength(2);
    for (const change of [{ note: null }, { amountPaise: 1 }, { category: "Food" }]) {
      const other = await createExpense(user, wedding, form(change));
      expect(other.isRepeat).toBe(false);
    }
    const elsewhere = await team();
    expect(await createExpense(elsewhere.user, elsewhere.wedding, form())).toMatchObject({
      isRepeat: false,
    });
  });

  it("goes by the day where the wedding is", () => {
    vi.useFakeTimers({ now: new Date("2027-02-13T20:00:00Z"), toFake: ["Date"] });
    try {
      // 14 Feb in India, and still 13 Feb in New York.
      expect(paymentDay("Asia/Kolkata").safeParse("2027-02-14").success).toBe(true);
      const newYork = paymentDay("America/New_York");
      expect(newYork.safeParse("2027-02-13").success).toBe(true);
      expect(newYork.safeParse("2027-02-14").success).toBe(false);
      expect(paymentDay("America/New_York", "2027-02-14").parse("2027-02-14")).toBe(
        "2027-02-14",
      );
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("changing an expense", () => {
  it("never undoes someone else's change", async () => {
    const { user, wedding, add } = await team();
    const id = await add();
    const theirs = { ...PAID, amountPaise: 70_000_00 };
    await updateExpense(user, wedding, id, { ...theirs, opened: PAID });
    await updateExpense(user, wedding, id, { ...theirs, opened: PAID }); // sent twice
    await expect(
      updateExpense(user, wedding, id, { ...PAID, note: "Mine", opened: PAID }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await getExpense(user, wedding, id)).toMatchObject(theirs);
  });

  it("says when it was deleted, and can be deleted twice", async () => {
    const { user, wedding, add } = await team();
    const id = await add();
    await deleteExpense(user, wedding, id);
    await deleteExpense(user, wedding, id);
    await expect(
      updateExpense(user, wedding, id, { ...PAID, opened: PAID }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("categories", () => {
  it("keeps one spelling, and offers the wedding's own ones", async () => {
    const { user, wedding, add } = await team();
    await add({ category: "  vEnue " });
    await add({ category: "pandal  lights" });
    await add({ category: "PANDAL LIGHTS", amountPaise: 1 });
    const saved = (await getExpenses(user, wedding)).map(({ category }) => category);
    expect(saved.sort()).toEqual(["Pandal lights", "Pandal lights", "Venue"]);
    const { categories: choices } = await getExpenseChoices(user, wedding);
    expect(choices).toHaveLength(14);
    expect(choices.at(-1)).toBe("Pandal lights");
    const other = await team();
    const others = await getExpenseChoices(other.user, other.wedding);
    expect(others.categories).toHaveLength(13);
  });

  it("shares them with vendors, but doesn't tell managers what was paid for", async () => {
    const { user, wedding, add, join } = await team();
    const manager = await join(["manager"]);
    await add({ category: "Surprise gift" });
    await createVendor(manager, wedding, {
      vendorId: new ObjectId().toHexString(),
      name: "Ravi",
      category: "Horse",
      phone: "98765 43210",
      note: null,
    });
    const forExpenses = await getExpenseChoices(user, wedding);
    const forVendors = await getVendorChoices(user, wedding);
    const forManager = await getVendorChoices(manager, wedding);
    expect(forExpenses.categories).toContain("Horse");
    expect(forVendors.categories).toContain("Surprise gift");
    expect(forManager).toMatchObject({ usedOnce: ["Horse"] });
    expect(forManager.categories).not.toContain("Surprise gift");
  });

  it("lets the capitals be corrected while only one record uses it", async () => {
    const { user, wedding, add } = await team();
    const id = await add({ category: "dj" });
    const rename = async (category: string) => {
      const saved = await getExpense(user, wedding, id);
      const { amountPaise, category: old, date, note } = saved;
      const opened = { amountPaise, category: old, date, note };
      await updateExpense(user, wedding, id, { ...opened, category, opened });
      return (await getExpense(user, wedding, id)).category;
    };
    const before = await getExpenseChoices(user, wedding);
    expect(before.usedOnce).toEqual(["Dj"]);
    expect(spellCategory("DJ", spelledByOthers(before, "Dj"))).toBe("DJ");
    expect(spellCategory("DJ", spelledByOthers(before))).toBe("Dj"); // for a new one
    expect(await rename("DJ")).toBe("DJ");
    expect(await rename("VENUE")).toBe("Venue");
    expect(await rename("DJ")).toBe("DJ");

    await createVendor(user, wedding, {
      vendorId: new ObjectId().toHexString(),
      name: "Ravi",
      category: "dj",
      phone: "98765 43210",
      note: null,
    });
    const after = await getExpenseChoices(user, wedding);
    expect(after.usedOnce).toEqual([]);
    expect(spellCategory("Dj", spelledByOthers(after, "DJ"))).toBe("DJ");
    expect(await rename("Dj")).toBe("DJ");
  });
});

describe("totals", () => {
  it("follow every change, and leave other weddings out", async () => {
    const { user, wedding, add } = await team();
    await (await team()).add();
    expect(await getExpenseSummary(user, wedding)).toEqual({
      totalPaise: 0,
      payments: 0,
    });
    const id = await add({ amountPaise: 10 });
    await add({ amountPaise: 20 });
    expect(await getExpenseSummary(user, wedding)).toEqual({
      totalPaise: 30,
      payments: 2,
    });
    const opened = { ...PAID, amountPaise: 10 };
    await updateExpense(user, wedding, id, { ...PAID, amountPaise: 15, opened });
    expect(await getExpenseSummary(user, wedding)).toMatchObject({ totalPaise: 35 });
    await deleteExpense(user, wedding, id);
    expect(await getExpenseSummary(user, wedding)).toMatchObject({ totalPaise: 20 });
  });

  it("puts the latest first, by month, and the largest category first", async () => {
    const { user, wedding, add } = await team();
    await add({ date: "2026-11-10", category: "Venue", amountPaise: 100 });
    await add({ date: "2026-12-05", category: "Food", amountPaise: 150 });
    await add({ date: "2026-11-28", category: "Venue", amountPaise: 250 });
    const all = await getExpenses(user, wedding);
    expect(
      groupByMonth(all).map(({ month, expenses }) => [month, expenses.length]),
    ).toEqual([
      ["2026-12", 1],
      ["2026-11", 2],
    ]);
    expect(all.map(({ date }) => date)).toEqual([
      "2026-12-05",
      "2026-11-28",
      "2026-11-10",
    ]);
    expect(totalByCategory(all)).toEqual([
      { category: "Venue", amountPaise: 350 },
      { category: "Food", amountPaise: 150 },
    ]);
  });
});

describe("other people", () => {
  const attempts = (user: ObjectId, wedding: ObjectId, id: ObjectId) => [
    () => getExpenses(user, wedding),
    () => getExpenseSummary(user, wedding),
    () => getExpenseChoices(user, wedding),
    () => getExpense(user, wedding, id),
    () => createExpense(user, wedding, form()),
    () => updateExpense(user, wedding, id, { ...PAID, note: null, opened: PAID }),
    () => deleteExpense(user, wedding, id),
  ];

  it.each<Role>(["bride", "groom", "admin"])("lets the %s see them", async (role) => {
    const { user, wedding, add } = await team([role]);
    await add();
    expect(await getExpenses(user, wedding)).toHaveLength(1);
  });

  it("refuses managers everything", async () => {
    const { wedding, add, join } = await team();
    const id = await add();
    const before = await expenses().find().toArray();
    for (const attempt of attempts(await join(["manager"]), wedding, id)) {
      await expect(attempt()).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    }
    expect(await expenses().find().toArray()).toEqual(before);
  });

  it("can't reach another wedding's expenses, also with their own wedding's ID", async () => {
    const mine = await team();
    const other = await team();
    const id = await mine.add();
    const before = await expenses().find().toArray();
    for (const attempt of attempts(other.user, mine.wedding, id)) {
      await expect(attempt()).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
    const change = { ...PAID, note: null, opened: PAID };
    await expect(getExpense(other.user, other.wedding, id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      updateExpense(other.user, other.wedding, id, change),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await deleteExpense(other.user, other.wedding, id);
    await expect(other.add({ expenseId: id.toHexString() })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await expenses().find().toArray()).toEqual(before);
  });

  it("must log in before any action", async () => {
    const ids = [new ObjectId().toHexString(), new ObjectId().toHexString()] as const;
    for (const result of await Promise.all([
      createExpenseAction(ids[0], form()),
      updateExpenseAction(...ids, {}),
      deleteExpenseAction(...ids),
      getLatestExpenseAction(...ids),
    ])) {
      expect(result).toMatchObject({ ok: false, error: { code: "NOT_LOGGED_IN" } });
    }
  });
});
