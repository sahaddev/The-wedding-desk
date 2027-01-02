import "server-only";
import { z } from "zod";

// Only the settings every page needs. Email, photos and the system routes have their own
// below.
const envSchema = z.object({
  // The database name is required. Without one, MongoDB silently uses "test".
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\/[^/?#]+\/[^/?#]+/),
  APP_URL: z.url({ protocol: /^https?$/ }),
});

export type Env = z.infer<typeof envSchema>;

/** A missing or wrong setting. The message holds setting names only, so it is safe to log. */
export class SettingsError extends Error {
  override name = "SettingsError";
}

const emailSchema = z.object({
  RESEND_API_KEY: z.string().min(1),
  EMAIL_FROM: z.string().min(1),
  EMAIL_DAILY_LIMIT: z.coerce.number().int().positive().default(100), // Resend's free plan
});

export type EmailSettings = z.infer<typeof emailSchema>;

// Resend's own test sender. It delivers only to the address of the Resend account.
const TEST_SENDER = "The Wedding Desk <onboarding@resend.dev>";

/** Read only when an email is about to go out, so the rest of the app works without them. */
export function getEmailSettings(
  source: Record<string, string | undefined> = process.env,
): EmailSettings {
  const isLive = source.VERCEL_ENV === "production";
  const parsed = emailSchema.safeParse({
    RESEND_API_KEY: source.RESEND_API_KEY,
    EMAIL_FROM: source.EMAIL_FROM || (isLive ? undefined : TEST_SENDER),
    EMAIL_DAILY_LIMIT: source.EMAIL_DAILY_LIMIT || undefined,
  });
  if (parsed.success) return parsed.data;
  const names = parsed.error.issues.map((issue) => issue.path.join("."));
  throw new SettingsError(
    `Missing or invalid settings: ${names.join(", ")}. See .env.example.`,
  );
}

const photoSchema = z.object({
  R2_ACCOUNT_ID: z.string().regex(/^[0-9a-f]{32}$/),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET: z.string().regex(/^[a-z0-9-]{3,63}$/),
});

export type PhotoSettings = z.infer<typeof photoSchema>;

/** Read only when a photo is saved or shown, so the rest of the app works without them. */
export function getPhotoSettings(
  source: Record<string, string | undefined> = process.env,
): PhotoSettings {
  const parsed = photoSchema.safeParse(source);
  if (parsed.success) return parsed.data;
  const names = parsed.error.issues.map((issue) => issue.path.join("."));
  throw new SettingsError(
    `Missing or invalid settings: ${names.join(", ")}. See .env.example.`,
  );
}

/**
 * The secret of a route that only Vercel or Resend may call. Without one, such as on a
 * developer's computer, the route refuses everybody.
 */
export function getRouteSecret(
  name: "CRON_SECRET" | "RESEND_WEBHOOK_SECRET",
  source: Record<string, string | undefined> = process.env,
): string {
  const secret = source[name] ?? "";
  if (secret.length >= 16) return secret;
  throw new SettingsError(`Missing or invalid settings: ${name}. See .env.example.`);
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Without https, the login cookie could be read on its way to the browser. */
function isUnsafeAddress(appUrl: string, nodeEnv: string | undefined): boolean {
  const { protocol, hostname } = new URL(appUrl);
  return nodeEnv === "production" && protocol !== "https:" && !LOCAL_HOSTS.has(hostname);
}

/** Reads settings when they are first needed, so a build works without them. */
export function getEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    // Name the settings only. Their values can be secrets.
    const names = [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))];
    throw new SettingsError(
      `Missing or invalid settings: ${names.join(", ")}. See .env.example.`,
    );
  }
  if (isUnsafeAddress(parsed.data.APP_URL, source.NODE_ENV)) {
    throw new SettingsError("APP_URL must start with https:// in production.");
  }
  return parsed.data;
}
