import { redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getEnv } from "@/lib/env";
import { AppError, ERROR_STATUS, toResponse, toResult } from "@/lib/result";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("toResult", () => {
  it("wraps data from a successful action", async () => {
    expect(await toResult(async () => ({ eventId: "1" }))).toEqual({
      ok: true,
      data: { eventId: "1" },
    });
  });

  it("returns an expected error with its code and message", async () => {
    const result = await toResult(async () => {
      throw new AppError("CONFLICT", "This wedding already has a bride.");
    });
    expect(result).toEqual({
      ok: false,
      error: { code: "CONFLICT", message: "This wedding already has a bride." },
    });
  });

  it("keeps private details out of the answer and the logs", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await toResult(async () => {
      throw new Error("duplicate key\n    { email: 'family@example.com' }");
    });
    expect(result).toMatchObject({ ok: false, error: { code: "SERVER_ERROR" } });
    expect(log).toHaveBeenCalledOnce();
    const seen = JSON.stringify([result, log.mock.calls]);
    expect(seen).not.toContain("family@example.com");
    expect(seen).not.toContain("duplicate key");
  });

  it("logs which setting is missing, without telling the user", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await toResult(async () => getEnv({}));
    expect(JSON.stringify(log.mock.calls)).toContain("MONGODB_URI");
    expect(JSON.stringify(result)).not.toContain("MONGODB_URI");
  });

  it("lets a Next.js redirect through", async () => {
    await expect(toResult(async () => redirect("/login"))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
  });
});

describe("toResponse", () => {
  it("has the ten documented codes and statuses", () => {
    expect(ERROR_STATUS).toEqual({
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
    });
  });

  it("sends the same JSON with the matching status", async () => {
    const result = await toResult(async () => {
      throw new AppError("NOT_FOUND", "Not found.");
    });
    const response = toResponse(result);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual(result);
    expect(toResponse({ ok: true, data: null }).status).toBe(200);
  });
});
