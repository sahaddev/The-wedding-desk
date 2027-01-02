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
import { sendInvitation } from "@/modules/invitations/emails";
import type { Invitation, SendOutcome } from "@/modules/invitations/types";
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

type Sending = Promise<Result<{ outcome: SendOutcome; version: string }>>;

export async function sendInvitationAction(
  weddingId: unknown,
  invitationId: unknown,
  input: unknown,
): Sending {
  return change(weddingId, (userId, wedding) =>
    sendInvitation(userId, wedding, parseInput(objectId, invitationId), input),
  );
}

/** One of many. The round brings the page up to date itself when it is over. */
export async function sendInRoundAction(
  weddingId: unknown,
  invitationId: unknown,
  input: unknown,
): Sending {
  return asUser(weddingId, (userId, wedding) =>
    sendInvitation(userId, wedding, parseInput(objectId, invitationId), input, {
      isRound: true,
    }),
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
