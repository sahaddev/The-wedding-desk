import { unstable_rethrow } from "next/navigation";
import type { Result } from "@/lib/result";

/**
 * Sends a form to the server. A dropped connection comes back as an error to show, like
 * any other. Thrown errors would replace the whole page, with everything typed in it.
 * Next.js also throws to change the page, so that goes through.
 */
export async function send<T>(request: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await request();
  } catch (error) {
    unstable_rethrow(error);
    return {
      ok: false,
      error: {
        code: "SERVER_ERROR",
        message:
          "We couldn’t reach the server. Your answers are still here. Check your connection and try again.",
      },
    };
  }
}
