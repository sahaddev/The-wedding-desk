import "server-only";
import { z } from "zod";

// Only the settings the app needs today. Photo, email and schedule settings are
// added here when those features are built.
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
