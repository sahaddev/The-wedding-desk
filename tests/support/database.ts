import { randomBytes } from "node:crypto";
import type { Db } from "mongodb";
import { afterAll, beforeAll } from "vitest";
import { closeClient, getClient } from "@/lib/db/client";
import { ensureIndexes } from "@/lib/db/indexes";
import { assertSafeDatabase } from "@/lib/db/safety";

/** Always the local replica set. Tests ignore MONGODB_URI, so they can't follow it. */
export function testDatabaseUri(name: string): string {
  return `mongodb://127.0.0.1:27018/${name}?replicaSet=rs0`;
}

/** Deletes a database only if it is the one this test file created. */
export async function dropTestDatabase(db: Db, expectedName: string): Promise<void> {
  if (db.databaseName !== expectedName) {
    throw new Error("Refused: connected to a different database from the test one.");
  }
  await db.dropDatabase();
}

/** Gives a test file its own database, then deletes it. Files can run together. */
export function createTestDatabase(): { readonly db: Db } {
  const uri = testDatabaseUri(`wedding_desk_${randomBytes(4).toString("hex")}_test`);
  assertSafeDatabase(uri, "test");

  // Set now, not in beforeAll, so that code at the top of a test file can't connect
  // to whatever MONGODB_URI the terminal holds.
  process.env.MONGODB_URI = uri;
  process.env.APP_URL = "http://localhost:3000";

  beforeAll(async () => {
    await ensureIndexes(getClient().db());
  });
  afterAll(async () => {
    await dropTestDatabase(getClient().db(), new URL(uri).pathname.slice(1));
    await closeClient();
  });

  return {
    get db() {
      return getClient().db();
    },
  };
}
