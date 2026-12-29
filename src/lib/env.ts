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
  return parsed.data;
}
