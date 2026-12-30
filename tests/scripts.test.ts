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
const env = { ...process.env, MONGODB_URI: testDatabaseUri(refusedName) };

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
    await expect(run(process.execPath, [script], { env })).rejects.toMatchObject({
      stderr: expect.stringContaining("Refused"),
    });
  });

  it.each([[[]], [["wedding_desk_dev"]]])(
    "refuses production without the database's exact name: %j",
    async (typed) => {
      const args = [script, "--production", ...typed];
      await expect(run(process.execPath, args, { env })).rejects.toMatchObject({
        stderr: expect.stringContaining("Refused"),
      });
    },
  );

  it("creates the indexes once the exact name is typed", async () => {
    const args = [script, "--production", refusedName];
    const { stdout } = await run(process.execPath, args, { env });
    expect(stdout).toContain(`30 indexes are ready in ${refusedName}.`);
  });
});
