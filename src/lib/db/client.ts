import "server-only";
import { type ClientSession, type Collection, type Document, MongoClient } from "mongodb";
import { getEnv } from "../env";
import type { CollectionName } from "./indexes";

// Kept on globalThis so that reloads in development reuse one connection pool.
const store = globalThis as typeof globalThis & { weddingDeskMongo?: MongoClient };

export function getClient(): MongoClient {
  store.weddingDeskMongo ??= new MongoClient(getEnv().MONGODB_URI);
  return store.weddingDeskMongo;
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
  const client = store.weddingDeskMongo;
  store.weddingDeskMongo = undefined;
  await client?.close();
}
