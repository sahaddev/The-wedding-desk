import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { MongoClient } from "mongodb";
import { afterAll, describe, expect, it } from "vitest";
import { testDatabaseUri } from "./support/database";

const run = promisify(execFile);
const script = fileURLToPath(new URL("../scripts/db-indexes.ts", import.meta.url));

// A local name the guard must refuse. It stays local even if the guard is removed.
const refusedName = "wedding_desk_refused";

afterAll(async () => {
  const client = new MongoClient(testDatabaseUri(refusedName));
  try {
    await client.db().dropDatabase();
  } finally {
    await client.close();
  }
});

describe("index script", () => {
  it("refuses a database not named for development or tests", async () => {
    const env = { ...process.env, MONGODB_URI: testDatabaseUri(refusedName) };
    await expect(run(process.execPath, [script], { env })).rejects.toMatchObject({
      stderr: expect.stringContaining("Refused"),
    });
  });
});
