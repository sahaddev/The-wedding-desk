"use server";

import { refresh } from "next/cache";
import { type Result, toResult } from "@/lib/result";
import { submitRsvp } from "@/modules/invitations/family";

/** For people without an account. The token from the page's address is their only key. */
export async function submitRsvpAction(
  token: unknown,
  input: unknown,
): Promise<Result<void>> {
  const result = await toResult(() => submitRsvp(token, input));
  // Also after a refusal: the event may have moved, or the link may have been replaced.
  refresh();
  return result;
}
