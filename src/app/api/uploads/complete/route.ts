import { toResponse, toResult } from "@/lib/result";
import { completeUploads } from "@/modules/photos/uploads";
import { findUploader, readBody } from "../caller";

/** The files are in R2. Checks them and puts the photos in the album. */
export async function POST(request: Request): Promise<Response> {
  return toResponse(
    await toResult(async () =>
      completeUploads(await readBody(request), await findUploader()),
    ),
  );
}
