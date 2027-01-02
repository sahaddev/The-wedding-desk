import "server-only";
import {
  type ClientSession,
  MongoServerError,
  type ObjectId,
  type WithId,
} from "mongodb";
import { z } from "zod";
import {
  CATEGORY_LENGTH,
  type CategoryChoices,
  listCategories,
  spellCategory,
  toCategoryChoices,
} from "@/lib/categories";
import { objectId } from "@/lib/ids";
import { hasPermission, requirePermission, type WeddingAccess } from "@/lib/permissions";
import { phoneKey } from "@/lib/phone";
import { AppError } from "@/lib/result";
import { optionalText, parseInput, phoneNumber, text } from "@/lib/validation";
import { listExpenseCategories } from "@/modules/expenses/records";
import { inTurn } from "@/modules/weddings/weddings";
import { listVendorCategories, type VendorRecord, vendors } from "./records";
import type { Vendor, VendorDetails } from "./types";

const vendorDetails = z.object({
  name: text(100),
  category: text(CATEGORY_LENGTH),
  phone: phoneNumber,
  note: optionalText(300),
});

// What a form started from. It is only ever compared with what is saved.
const openedVendor = z.object({
  opened: z.object({
    name: z.string(),
    category: z.string(),
    phone: z.string(),
    note: z.string().nullable(),
  }),
});

const isSame = (one: VendorDetails, other: VendorDetails) =>
  one.name === other.name &&
  one.category === other.category &&
  one.phone === other.phone &&
  one.note === other.note;

const notFound = () =>
  new AppError("NOT_FOUND", "We couldn’t find that vendor. It may have been deleted.");

/** Every vendor of a wedding, by name. */
export async function getVendors(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<Vendor[]> {
  const access = await requirePermission(userId, weddingId, "vendors");
  const records = await vendors().find({ weddingId: access.weddingId }).toArray();
  return records.map(toVendor).sort((a, b) => a.name.localeCompare(b.name));
}

/** For the dashboard. */
export async function countVendors(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<number> {
  const access = await requirePermission(userId, weddingId, "vendors");
  return vendors().countDocuments({ weddingId: access.weddingId });
}

/** The choices on the vendor form. */
export async function getVendorChoices(
  userId: ObjectId,
  weddingId: ObjectId,
): Promise<CategoryChoices> {
  const access = await requirePermission(userId, weddingId, "vendors");
  return toCategoryChoices(await readUsedCategories(access));
}

export async function getVendor(
  userId: ObjectId,
  weddingId: ObjectId,
  vendorId: ObjectId,
): Promise<Vendor> {
  const access = await requirePermission(userId, weddingId, "vendors");
  const record = await vendors().findOne({ _id: vendorId, weddingId: access.weddingId });
  if (!record) throw notFound();
  return toVendor(record);
}

export async function createVendor(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<{ vendorId: string }> {
  const access = await requirePermission(userId, weddingId, "vendors");
  // Chosen by the browser, so sending the same form again can't add a second vendor.
  const { vendorId } = parseInput(z.object({ vendorId: objectId }), input);
  const details = await readDetails(access, input);
  const mine = { _id: vendorId, weddingId: access.weddingId };
  const now = new Date();
  try {
    await inTurn(access.weddingId, async (transaction) => {
      await checkNumberIsNew(mine, details.phone, transaction);
      await vendors().insertOne(
        { ...mine, ...details, createdAt: now, updatedAt: now },
        { session: transaction },
      );
    });
  } catch (error) {
    if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
    const saved = await vendors().findOne(mine);
    if (!saved) {
      throw new AppError("CONFLICT", "We couldn’t add the vendor. Please try again.");
    }
    if (!isSame(saved, details)) {
      throw new AppError(
        "INVALID_INPUT",
        "This vendor was already added. To change it, close this and open it from the list.",
      );
    }
  }
  return { vendorId: vendorId.toHexString() };
}

/**
 * Saves a vendor's details. `opened` holds the ones the form started from. If someone else
 * has changed them since, nothing is saved and this throws `CONFLICT`.
 */
export async function updateVendor(
  userId: ObjectId,
  weddingId: ObjectId,
  vendorId: ObjectId,
  input: unknown,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "vendors");
  const { opened } = parseInput(openedVendor, input);
  const details = await readDetails(access, input, vendorId);
  const mine = { _id: vendorId, weddingId: access.weddingId };
  const save = (transaction?: ClientSession) =>
    vendors().updateOne(
      { ...mine, ...opened },
      { $set: { ...details, updatedAt: new Date() } },
      { session: transaction },
    );
  // Vendors that already share a number can still change in other ways.
  const hasNewNumber = phoneKey(details.phone) !== phoneKey(opened.phone);
  const { matchedCount } = hasNewNumber
    ? await inTurn(access.weddingId, async (transaction) => {
        await checkNumberIsNew(mine, details.phone, transaction);
        return save(transaction);
      })
    : await save();
  if (matchedCount > 0) return;

  const saved = await vendors().findOne(mine);
  if (!saved) throw notFound();
  if (isSame(saved, details)) return; // the same form arrived twice
  throw new AppError("CONFLICT", "Someone else changed this vendor. Nothing was saved.");
}

export async function deleteVendor(
  userId: ObjectId,
  weddingId: ObjectId,
  vendorId: ObjectId,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "vendors");
  await vendors().deleteOne({ _id: vendorId, weddingId: access.weddingId });
}

async function checkNumberIsNew(
  { _id, weddingId }: { _id: ObjectId; weddingId: ObjectId },
  phone: string,
  transaction: ClientSession,
): Promise<void> {
  const others = await vendors()
    .find(
      { weddingId, _id: { $ne: _id } },
      { projection: { name: 1, phone: 1 }, session: transaction },
    )
    .toArray();
  const same = others.find((other) => phoneKey(other.phone) === phoneKey(phone));
  if (!same) return;
  const message = `You already have this number saved as ${same.name}`;
  throw new AppError("INVALID_INPUT", message, { phone: message });
}

/** Managers don't get the categories that only expenses use. */
async function readUsedCategories(
  { weddingId, roles }: WeddingAccess,
  exceptVendor?: ObjectId,
): Promise<string[]> {
  const used = await Promise.all([
    listVendorCategories(weddingId, exceptVendor),
    hasPermission(roles, "expenses") ? listExpenseCategories(weddingId) : [],
  ]);
  return used.flat();
}

async function readDetails(
  access: WeddingAccess,
  input: unknown,
  vendorId?: ObjectId,
): Promise<VendorDetails> {
  const details = parseInput(vendorDetails, input);
  // A saved vendor's own spelling doesn't count, so its capitals can be corrected.
  const categories = listCategories(await readUsedCategories(access, vendorId));
  return { ...details, category: spellCategory(details.category, categories) };
}

const toVendor = (record: WithId<VendorRecord>): Vendor => ({
  id: record._id.toHexString(),
  name: record.name,
  category: record.category,
  phone: record.phone,
  note: record.note,
});
