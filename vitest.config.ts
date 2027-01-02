import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path("./src"),
      // "server-only" throws outside Next.js, so tests swap in an empty file.
      "server-only": path("./tests/support/server-only.ts"),
    },
  },
  test: {
    environment: "node",
    // Replaces any real address from the terminal, even in a test file that
    // doesn't ask for a database of its own.
    env: {
      MONGODB_URI: "mongodb://127.0.0.1:27018/wedding_desk_unused_test?replicaSet=rs0",
      APP_URL: "http://localhost:3000",
      // No test can send a real email, whatever the terminal has.
      RESEND_API_KEY: "",
      EMAIL_TEST_RECIPIENTS: "",
      VERCEL_ENV: "",
    },
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/support/global-setup.ts"],
  },
});
