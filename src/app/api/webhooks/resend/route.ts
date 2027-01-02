import { getRouteSecret } from "@/lib/env";
import { AppError, toResponse, toResult } from "@/lib/result";
import { isFromResend, readLostEmail } from "@/modules/email/reports";
import { noteLostEmail } from "@/modules/invitations/emails";

/** Resend reports here when an email doesn't arrive, so the team can see it. */
export async function POST(request: Request): Promise<Response> {
  return toResponse(
    await toResult(async () => {
      const secret = getRouteSecret("RESEND_WEBHOOK_SECRET");
      const body = await request.text();
      if (!isFromResend(request.headers, body, secret)) {
        throw new AppError("INVALID_INPUT", "The signature is wrong.");
      }
      const key = readLostEmail(body);
      if (key) await noteLostEmail(key);
    }),
  );
}
