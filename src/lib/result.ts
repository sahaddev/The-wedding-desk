import "server-only";
import { unstable_rethrow } from "next/navigation";
import { SettingsError } from "./env";

/** Every error code and its HTTP status, from docs/API_DESIGN.md. */
export const ERROR_STATUS = {
  INVALID_INPUT: 400,
  INVALID_LOGIN: 401,
  NOT_LOGGED_IN: 401,
  NOT_ALLOWED: 403,
  NOT_FOUND: 404,
  LINK_EXPIRED: 410,
  CONFLICT: 409,
  STORAGE_FULL: 409,
  TOO_MANY_REQUESTS: 429,
  SERVER_ERROR: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export type ActionError = {
  code: ErrorCode;
  message: string; // safe to show to the person
  fields?: Record<string, string>; // problems with single form fields
};

export type Result<T> = { ok: true; data: T } | { ok: false; error: ActionError };

/** An expected failure. Its message is shown to the person, so keep it safe. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly fields?: Record<string, string>;

  constructor(code: ErrorCode, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.fields = fields;
  }
}

/** Wrap every server action and HTTP route in this, so each returns a `Result`. */
export async function toResult<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    // Next.js throws to redirect or show "not found". Let those through.
    unstable_rethrow(error);

    if (error instanceof AppError) {
      const { code, message, fields } = error;
      return { ok: false, error: { code, message, ...(fields && { fields }) } };
    }

    logUnexpected(error);
    return {
      ok: false,
      error: { code: "SERVER_ERROR", message: "Something went wrong. Please try again." },
    };
  }
}

/** The same JSON as an action, with the matching HTTP status. */
export function toResponse<T>(result: Result<T>): Response {
  return Response.json(result, {
    status: result.ok ? 200 : ERROR_STATUS[result.error.code],
  });
}

/**
 * Leaves out the error's message, because database errors can repeat emails and
 * tokens. The type, code and code location are enough to find the cause. Settings, photo
 * storage and email errors are the exception: their messages never hold anything private.
 */
export function logUnexpected(error: unknown): void {
  if (!(error instanceof Error)) {
    console.error("Unexpected error", { type: typeof error });
    return;
  }
  console.error("Unexpected error", {
    type: error.name,
    message: isSafeToLog(error) ? error.message : undefined,
    code: "code" in error ? error.code : undefined,
    at: error.stack?.split("\n").filter((line) => /^\s+at /.test(line)),
  });
}

const isSafeToLog = (error: Error) =>
  error instanceof SettingsError || ["EmailError", "StorageError"].includes(error.name);
