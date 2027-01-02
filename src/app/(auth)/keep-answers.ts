import type { Result } from "@/lib/result";

/**
 * Lets a form's action fail without a connection. The error then shows above the form,
 * and what was typed stays. Next.js throws to change the page, so that goes through.
 */
export const keepAnswers =
  <T>(action: (previous: unknown, form: FormData) => Promise<Result<T>>) =>
  async (previous: unknown, form: FormData): Promise<Result<T>> => {
    try {
      return await action(previous, form);
    } catch (error) {
      if (error instanceof Error && "digest" in error) throw error;
      return {
        ok: false,
        error: {
          code: "SERVER_ERROR",
          message: "We couldn’t reach the server. Check your connection and try again.",
        },
      };
    }
  };
