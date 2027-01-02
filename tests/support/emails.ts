import { afterEach, beforeEach, vi } from "vitest";

type Sent = {
  to: string;
  subject: string;
  html: string;
  text: string;
  from: string;
  /** Only in an email to a family. */
  tags?: { name: string; value: string }[];
};

/** Acts as the live site, with a stand-in for Resend. No test can send a real email. */
export function catchEmails() {
  const sent: Sent[] = [];
  const resend = {
    status: 200,
    isDown: false,
    keys: [] as string[],
    /** Answers for the next requests, before `status` counts. "lost" sends without one. */
    next: [] as ("lost" | { status: number; name: string })[],
  };
  beforeEach(() => {
    sent.length = 0;
    Object.assign(resend, { status: 200, isDown: false, keys: [], next: [] });
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("EMAIL_FROM", "The Wedding Desk <hello@example.com>");
    vi.stubEnv("EMAIL_DAILY_LIMIT", "1000");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url !== "https://api.resend.com/emails") throw new Error("Unexpected request");
      resend.keys.push(new Headers(init.headers).get("Idempotency-Key") ?? "");
      if (resend.isDown) throw new Error("no connection");
      const planned = resend.next.shift();
      if (planned === "lost") {
        sent.push(JSON.parse(String(init.body)) as Sent);
        throw new Error("timeout");
      }
      if (planned) {
        const headers = { "retry-after": "0" };
        return Response.json({ name: planned.name }, { status: planned.status, headers });
      }
      if (resend.status === 200) sent.push(JSON.parse(String(init.body)) as Sent);
      return Response.json({ name: "validation_error" }, { status: resend.status });
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  return {
    sent,
    resend,
    /** The secret in the last email's link. */
    lastToken: () =>
      /\/(?:setup|reset)\/([\w-]{43})\s/.exec(sent.at(-1)?.text ?? "")![1]!,
  };
}
