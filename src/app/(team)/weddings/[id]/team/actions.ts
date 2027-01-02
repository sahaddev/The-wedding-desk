"use server";

import type { ObjectId } from "mongodb";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { objectId } from "@/lib/ids";
import { AppError, type Result, toResult } from "@/lib/result";
import { parseInput } from "@/lib/validation";
import type { User } from "@/modules/auth/accounts";
import { getCurrentUser } from "@/modules/auth/current-user";
import {
  addMember,
  correctCoupleEmail,
  leaveTeam,
  removeMember,
  resendInvite,
} from "@/modules/team/team";
import type { Outcome } from "@/modules/team/types";

export async function addMemberAction(
  weddingId: unknown,
  input: unknown,
): Promise<Result<Outcome>> {
  return change(weddingId, (userId, wedding) => addMember(userId, wedding, input));
}

export async function resendInviteAction(
  weddingId: unknown,
  memberId: unknown,
): Promise<Result<Outcome>> {
  return change(weddingId, (userId, wedding) =>
    resendInvite(userId, wedding, parseInput(objectId, memberId)),
  );
}

export async function correctCoupleEmailAction(
  weddingId: unknown,
  memberId: unknown,
  input: unknown,
): Promise<Result<Outcome>> {
  return change(weddingId, (userId, wedding) =>
    correctCoupleEmail(userId, wedding, parseInput(objectId, memberId), input),
  );
}

export async function removeMemberAction(
  weddingId: unknown,
  memberId: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) =>
    removeMember(userId, wedding, parseInput(objectId, memberId)),
  );
}

/** For anyone in the team. Afterwards they can't open the wedding, so it leads away. */
export async function leaveWeddingAction(weddingId: unknown): Promise<Result<never>> {
  return toResult(async () => {
    await leaveTeam((await loggedInUser()).id, parseInput(objectId, weddingId));
    redirect("/weddings");
  });
}

async function loggedInUser(): Promise<User> {
  const user = await getCurrentUser();
  if (user) return user;
  throw new AppError("NOT_LOGGED_IN", "Your login has ended. Please log in again.");
}

async function change<T>(
  weddingId: unknown,
  save: (userId: ObjectId, weddingId: ObjectId) => Promise<T>,
): Promise<Result<T>> {
  const result = await toResult(async () => {
    const user = await loggedInUser();
    return save(user.id, parseInput(objectId, weddingId));
  });
  // Most refusals mean that the page is out of date, such as after someone else's change.
  if (result.ok || result.error.code !== "NOT_LOGGED_IN") refresh();
  return result;
}
