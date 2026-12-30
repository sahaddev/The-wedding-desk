import type { CreateIndexesOptions, Db, IndexSpecification } from "mongodb";

type Index = [keys: IndexSpecification, options?: CreateIndexesOptions];

const unique = { unique: true };
const deleteAtExpiry = { expireAfterSeconds: 0 };
const NINETY_DAYS_IN_SECONDS = 7_776_000;

/**
 * The 14 collections and 30 indexes in docs/DATABASE_DESIGN.md. Events have a `day`
 * there instead of `startsAt`, as docs/decisions.md explains.
 */
export const INDEXES = {
  // Accounts
  users: [[{ email: 1 }, unique]],
  sessions: [
    [{ tokenHash: 1 }, unique],
    [{ userId: 1 }],
    [{ expiresAt: 1 }, deleteAtExpiry],
  ],
  authTokens: [
    [{ tokenHash: 1 }, unique],
    [{ expiresAt: 1 }, deleteAtExpiry],
  ],

  // Weddings and team
  weddings: [[{ slug: 1 }, unique]],
  memberships: [
    [{ weddingId: 1, userId: 1 }, unique],
    [{ userId: 1 }],
    [
      { weddingId: 1 },
      { name: "one_bride", unique: true, partialFilterExpression: { roles: "bride" } },
    ],
    [
      { weddingId: 1 },
      { name: "one_groom", unique: true, partialFilterExpression: { roles: "groom" } },
    ],
  ],

  // Planning
  events: [[{ weddingId: 1, day: 1 }], [{ day: 1 }], [{ uploadToken: 1 }, unique]],
  tasks: [[{ weddingId: 1, status: 1, dueDate: 1 }]],
  expenses: [[{ weddingId: 1, date: -1 }]],
  vendors: [[{ weddingId: 1, category: 1 }]],

  // Guests
  invitations: [
    [{ token: 1 }, unique],
    [{ weddingId: 1, eventIds: 1 }],
    [{ weddingId: 1, familyName: 1 }],
  ],
  photos: [
    [{ weddingId: 1, eventId: 1, status: 1, createdAt: -1 }],
    [{ status: 1, createdAt: 1 }],
  ],

  // System
  emailJobs: [
    [{ dedupeKey: 1 }, unique],
    [{ status: 1, priority: 1, nextAttemptAt: 1 }],
    [{ batchId: 1 }],
    [{ providerId: 1 }],
    [{ finishedAt: 1 }, { expireAfterSeconds: NINETY_DAYS_IN_SECONDS }],
  ],
  emailUsage: [[{ day: 1 }, unique]],
  rateLimits: [
    [{ key: 1 }, unique],
    [{ expiresAt: 1 }, deleteAtExpiry],
  ],
} satisfies Record<string, Index[]>;

export type CollectionName = keyof typeof INDEXES;

/** Creates any missing index. Running it again changes nothing. */
export async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all(
    Object.entries(INDEXES).map(async ([name, indexes]: [string, Index[]]) => {
      for (const [keys, options] of indexes) {
        await db.collection(name).createIndex(keys, options);
      }
    }),
  );
}
