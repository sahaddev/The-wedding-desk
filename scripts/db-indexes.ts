// Creates the indexes in a development database. Safe to run again.
import { MongoClient } from "mongodb";
import { ensureIndexes, INDEXES } from "../src/lib/db/indexes.ts";
import { assertSafeDatabase } from "../src/lib/db/safety.ts";

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("MONGODB_URI is missing. Copy .env.example to .env.local.");
assertSafeDatabase(uri, "development");

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5_000 });
try {
  const db = client.db();
  await ensureIndexes(db);
  const count = Object.values(INDEXES).flat().length;
  console.log(`${count} indexes are ready in ${db.databaseName}.`);
} finally {
  await client.close();
}
