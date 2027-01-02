import "server-only";
import { type ClientSession, type Collection, type Document, MongoClient } from "mongodb";
import { getEnv } from "../env";
import type { CollectionName } from "./indexes";

// Kept on globalThis so that reloads in development reuse one connection pool.
const store = globalThis as typeof globalThis & { weddingDeskClient?: MongoClient };

export function getClient(): MongoClient {
  if (store.weddingDeskClient) return store.weddingDeskClient;
  const client = new MongoClient(getEnv().MONGODB_URI);
  // A client that couldn't connect stays closed for good. Without this, the app would keep
  // failing after the database is back, until someone restarts it.
  client.on("topologyClosed", () => {
    if (store.weddingDeskClient === client) store.weddingDeskClient = undefined;
  });
  store.weddingDeskClient = client;
  return client;
}

/**
 * A typed collection. Only the module that owns a collection should call this for
 * it; other modules use that module's functions.
 */
export function getCollection<T extends Document>(name: CollectionName): Collection<T> {
  return getClient().db().collection<T>(name);
}

/**
 * Saves every change or none of them. Pass `session` to each database call inside
 * `work`. MongoDB may run `work` again, so it must not send emails or call other
 * services.
 */
export function withTransaction<T>(
  work: (session: ClientSession) => Promise<T>,
): Promise<T> {
  return getClient().withSession((session) =>
    session.withTransaction(() => work(session)),
  );
}

export async function closeClient(): Promise<void> {
  const client = store.weddingDeskClient;
  store.weddingDeskClient = undefined;
  await client?.close();
}
