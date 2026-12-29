import { MongoClient } from "mongodb";
import { assertSafeDatabase } from "../../src/lib/db/safety";

/** Stops the run with a clear message when the local database isn't ready. */
export default async function setup(): Promise<void> {
  const uri = "mongodb://127.0.0.1:27018/wedding_desk_test?replicaSet=rs0";
  assertSafeDatabase(uri, "test");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 3_000 });
  try {
    await client.db().command({ ping: 1 });
  } catch {
    throw new Error("The local database isn’t running. Start it with: npm run db:start");
  } finally {
    await client.close();
  }
}
