"use server";

import { objectId } from "@/lib/ids";
import type { Result } from "@/lib/result";
import { parseInput } from "@/lib/validation";
import {
  createInvitation,
  deleteInvitation,
  getInvitation,
  replaceInvitationLink,
  updateInvitation,
} from "@/modules/invitations/invitations";
import type { Invitation } from "@/modules/invitations/types";
import { asUser, change } from "../action-parts";

export async function createInvitationAction(
  weddingId: unknown,
  input: unknown,
): Promise<Result<Invitation>> {
  return change(weddingId, (userId, wedding) => createInvitation(userId, wedding, input));
}

export async function updateInvitationAction(
  weddingId: unknown,
  invitationId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) =>
    updateInvitation(userId, wedding, parseInput(objectId, invitationId), input),
  );
}

export async function replaceInvitationLinkAction(
  weddingId: unknown,
  invitationId: unknown,
  input: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) =>
    replaceInvitationLink(userId, wedding, parseInput(objectId, invitationId), input),
  );
}

export async function deleteInvitationAction(
  weddingId: unknown,
  invitationId: unknown,
): Promise<Result<void>> {
  return change(weddingId, (userId, wedding) =>
    deleteInvitation(userId, wedding, parseInput(objectId, invitationId)),
  );
}

/** What is saved now, for an edit form that someone else's change has overtaken. */
export async function getLatestInvitationAction(
  weddingId: unknown,
  invitationId: unknown,
): Promise<Result<Invitation>> {
  return asUser(weddingId, (userId, wedding) =>
    getInvitation(userId, wedding, parseInput(objectId, invitationId)),
  );
}
