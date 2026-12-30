import { MongoClient } from "mongodb";

type Purpose = "development" | "test";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

/**
 * Lets the index script reach a production database, but only when the person typed
 * that database's exact name. A setting left over from other work then can't decide.
 */
export function assertConfirmedDatabase(
  uri: string,
  typedName: string | undefined,
): void {
  const { dbName } = new MongoClient(uri).options;
  if (!typedName || typedName !== dbName) {
    throw new Error(
      "Refused: type the exact name of the database that MONGODB_URI points to.",
    );
  }
}

/**
 * Stops scripts and tests from touching a production database. It allows only names
 * that are clearly safe, so an unexpected name is refused instead of trusted.
 */
export function assertSafeDatabase(
  uri: string,
  purpose: Purpose,
  env: Record<string, string | undefined> = process.env,
): void {
  if (env.NODE_ENV === "production" || env.VERCEL_ENV === "production") {
    throw new Error("Refused: this must not run in a production environment.");
  }

  // The driver reads the address, so this check sees exactly what it would connect to.
  const { dbName, hosts, srvHost } = new MongoClient(uri).options;

  if (purpose === "development") {
    if (!/_(dev|test)$/.test(dbName)) {
      throw new Error("Refused: the database name must end in _dev or _test.");
    }
    return;
  }

  const isLocal = !srvHost && hosts.every((h) => LOCAL_HOSTS.has(h.host ?? ""));
  if (!isLocal || !dbName.endsWith("_test")) {
    throw new Error("Refused: tests need a local database with a name ending in _test.");
  }
}
