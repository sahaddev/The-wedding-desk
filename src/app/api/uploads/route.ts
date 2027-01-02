import { toResponse, toResult } from "@/lib/result";
import { requestUploads } from "@/modules/photos/uploads";
import { findUploader, readBody } from "./caller";

/** Gives upload links to the team, or to whoever holds an event's QR code. */
export async function POST(request: Request): Promise<Response> {
  return toResponse(
    await toResult(async () =>
      requestUploads(await readBody(request), await findUploader()),
    ),
  );
}
