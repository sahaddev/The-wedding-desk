// Creates any missing index. Safe to run again: it never changes or deletes data.
// A database not named for development needs --production and its exact name.
import { parseArgs } from "node:util";
import { MongoClient } from "mongodb";
import { ensureIndexes, INDEXES } from "../src/lib/db/indexes.ts";
import { assertConfirmedDatabase, assertSafeDatabase } from "../src/lib/db/safety.ts";

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("MONGODB_URI is missing. See README.md for where to set it.");
const { values, positionals } = parseArgs({
  options: { production: { type: "boolean" } },
  allowPositionals: true,
});
if (values.production) assertConfirmedDatabase(uri, positionals[0]);
else assertSafeDatabase(uri, "development");

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5_000 });
try {
  const db = client.db();
  await ensureIndexes(db);
  const count = Object.values(INDEXES).flat().length;
  console.log(`${count} indexes are ready in ${db.databaseName}.`);
} finally {
  await client.close();
}
