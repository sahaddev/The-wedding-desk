import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { closeClient, getClient, withTransaction } from "@/lib/db/client";
import { ensureIndexes, INDEXES } from "@/lib/db/indexes";
import { createTestDatabase, dropTestDatabase } from "./support/database";

const database = createTestDatabase();
const addressAtTopOfFile = process.env.MONGODB_URI;

// Written out from docs/DATABASE_DESIGN.md, so a change to the code can't change it.
// Events use `day` instead of `startsAt`, from docs/decisions.md.
const DESIGNED = [
  'users {"email":1} unique',
  'sessions {"tokenHash":1} unique',
  'sessions {"userId":1}',
  'sessions {"expiresAt":1} ttl=0',
  'authTokens {"tokenHash":1} unique',
  'authTokens {"expiresAt":1} ttl=0',
  'weddings {"slug":1} unique',
  'memberships {"weddingId":1,"userId":1} unique',
  'memberships {"userId":1}',
  'memberships {"weddingId":1} unique only={"roles":"bride"}',
  'memberships {"weddingId":1} unique only={"roles":"groom"}',
  'events {"weddingId":1,"day":1}',
  'events {"day":1}',
  'events {"uploadToken":1} unique',
  'tasks {"weddingId":1,"status":1,"dueDate":1}',
  'expenses {"weddingId":1,"date":-1}',
  'vendors {"weddingId":1,"category":1}',
  'invitations {"token":1} unique',
  'invitations {"weddingId":1,"eventIds":1}',
  'invitations {"weddingId":1,"familyName":1}',
  'photos {"weddingId":1,"eventId":1,"status":1,"createdAt":-1}',
  'photos {"status":1,"createdAt":1}',
  'emailJobs {"dedupeKey":1} unique',
  'emailJobs {"status":1,"priority":1,"nextAttemptAt":1}',
  'emailJobs {"batchId":1}',
  'emailJobs {"providerId":1}',
  'emailJobs {"finishedAt":1} ttl=7776000',
  'emailUsage {"day":1} unique',
  'rateLimits {"key":1} unique',
  'rateLimits {"expiresAt":1} ttl=0',
];

async function listIndexes(): Promise<string[]> {
  const lists = await Promise.all(
    Object.keys(INDEXES).map(async (name) => {
      const indexes = await database.db.collection(name).indexes();
      return indexes
        .filter((index) => index.name !== "_id_")
        .map((index) =>
          [
            name,
            JSON.stringify(index.key),
            index.unique && "unique",
            index.expireAfterSeconds !== undefined && `ttl=${index.expireAfterSeconds}`,
            index.partialFilterExpression &&
              `only=${JSON.stringify(index.partialFilterExpression)}`,
          ]
            .filter(Boolean)
            .join(" "),
        );
    }),
  );
  return lists.flat().sort();
}

describe("indexes", () => {
  it("creates exactly the documented indexes, and running again adds none", async () => {
    expect(await listIndexes()).toEqual([...DESIGNED].sort());
    await ensureIndexes(database.db);
    expect(await listIndexes()).toEqual([...DESIGNED].sort());
  });

  it.each(["bride", "groom"])("allows only one %s in a wedding", async (role) => {
    const memberships = database.db.collection("memberships");
    const weddingId = new ObjectId();
    const add = (roles: string[], wedding = weddingId) =>
      memberships.insertOne({ weddingId: wedding, userId: new ObjectId(), roles });

    await add([role, "admin"]);
    await expect(add([role])).rejects.toMatchObject({ code: 11000 });
    await add(["manager"]);
    await add(["manager"]);
    await add([role], new ObjectId());
  });
});

describe("withTransaction", () => {
  it("saves every change together", async () => {
    const weddingId = new ObjectId();
    const result = await withTransaction(async (session) => {
      await database.db.collection("tasks").insertOne({ weddingId }, { session });
      await database.db.collection("vendors").insertOne({ weddingId }, { session });
      return "saved";
    });
    expect(result).toBe("saved");
    expect(await database.db.collection("tasks").countDocuments({ weddingId })).toBe(1);
    expect(await database.db.collection("vendors").countDocuments({ weddingId })).toBe(1);
  });

  it("saves nothing when one step fails", async () => {
    const weddingId = new ObjectId();
    const attempt = withTransaction(async (session) => {
      await database.db.collection("tasks").insertOne({ weddingId }, { session });
      throw new Error("second step failed");
    });
    await expect(attempt).rejects.toThrow("second step failed");
    expect(await database.db.collection("tasks").countDocuments({ weddingId })).toBe(0);
  });
});

describe("the connection", () => {
  it("works again by itself after the database was off", async () => {
    await closeClient();
    const address = process.env.MONGODB_URI;
    const ping = () => getClient().db().command({ ping: 1 });
    try {
      // Nothing listens on port 1, like a database that isn't started.
      process.env.MONGODB_URI =
        "mongodb://127.0.0.1:1/off_test?serverSelectionTimeoutMS=100";
      await expect(ping()).rejects.toThrow();
      await expect(ping()).rejects.toThrow("ECONNREFUSED"); // not "Topology is closed"
    } finally {
      process.env.MONGODB_URI = address;
    }
    await expect(ping()).resolves.toMatchObject({ ok: 1 });
  });
});

describe("test database safety", () => {
  it("points at its own database before any test or hook runs", () => {
    expect(addressAtTopOfFile).toMatch(
      /^mongodb:\/\/127\.0\.0\.1:27018\/wedding_desk_[0-9a-f]{8}_test\?/,
    );
  });

  it("won’t delete a database it didn’t create", async () => {
    await expect(dropTestDatabase(database.db, "another_test")).rejects.toThrow(
      "Refused",
    );
  });
});
