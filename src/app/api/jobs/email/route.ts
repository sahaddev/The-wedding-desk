import { createHash, timingSafeEqual } from "node:crypto";
import { getRouteSecret } from "@/lib/env";
import { AppError, toResponse, toResult } from "@/lib/result";
import { sendDueReminders } from "@/modules/invitations/emails";

export const maxDuration = 60; // seconds

const hash = (text: string) => createHash("sha256").update(text).digest();

/** Sends the reminders that are due. vercel.json has Vercel call this every 15 minutes. */
export async function POST(request: Request): Promise<Response> {
  return toResponse(
    await toResult(async () => {
      const expected = `Bearer ${getRouteSecret("CRON_SECRET")}`;
      const given = request.headers.get("authorization") ?? "";
      if (!timingSafeEqual(hash(given), hash(expected))) {
        throw new AppError("NOT_ALLOWED", "Only the schedule may call this.");
      }
      return sendDueReminders();
    }),
  );
}
