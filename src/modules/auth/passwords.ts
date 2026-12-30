import "server-only";
import { hash, verify } from "@node-rs/argon2";

// The OWASP minimum for Argon2id: 19 MiB of memory, 2 passes, 1 thread. The
// package uses Argon2id unless told otherwise, and a test checks that it did.
const OPTIONS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

// The hash of a random password that was never kept. It is fixed, so nothing has to be
// hashed first, and it must use the same OPTIONS as real ones to take as long.
export const DECOY_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$xJV0rAwOtGbUSiDcj6hHAQ$9Z1P/uMZOBw4la9pFw5CbpyG3iKSiUfDFjzwQ7UStH4";

/**
 * Pass `null` when the account doesn't exist or has no password yet. The check
 * then takes as long as a real one, so its timing doesn't reveal who has an account.
 */
export async function passwordMatches(
  passwordHash: string | null,
  password: string,
): Promise<boolean> {
  if (passwordHash) return verify(passwordHash, password);
  await verify(DECOY_HASH, password);
  return false;
}
