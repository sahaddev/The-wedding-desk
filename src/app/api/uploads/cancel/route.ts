import { toResponse, toResult } from "@/lib/result";
import { cancelUploads } from "@/modules/photos/uploads";
import { findUploader, readBody } from "../caller";

/** An upload broke off. Gives back what it held, unless the photo arrived after all. */
export async function POST(request: Request): Promise<Response> {
  return toResponse(
    await toResult(async () =>
      cancelUploads(await readBody(request), await findUploader()),
    ),
  );
}
