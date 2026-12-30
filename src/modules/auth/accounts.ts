import "server-only";
import { type ClientSession, MongoServerError, ObjectId } from "mongodb";
import { z } from "zod";
import { getCollection, withTransaction } from "@/lib/db/client";
import { clearAttempts, countAttempt, uncountAttempt } from "@/lib/rate-limits";
import { AppError } from "@/lib/result";
import { parseInput, text } from "@/lib/validation";
import { hasVisibleText } from "@/lib/visible-text";
import { hashPassword, passwordMatches } from "./passwords";
import { findSessionUserId, type NewSession, startSession } from "./sessions";

type UserRecord = {
  name: string;
  email: string;
  passwordHash: string | null; // empty until the person sets up their login
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type User = { id: ObjectId; name: string; email: string };

const users = () => getCollection<UserRecord>("users");

const email = z
  .string("Enter your email")
  .trim()
  .toLowerCase()
  .min(1, "Enter your email")
  .max(254, "Use 254 characters or fewer")
  .pipe(z.email("Enter a valid email, like you@example.com"));

// Passwords are never trimmed. The upper limit stops huge inputs from tying up the server.
const MAX_PASSWORD_LENGTH = 200;

const newPassword = z
  .string("Enter a password")
  .min(10, "Use at least 10 characters")
  .max(MAX_PASSWORD_LENGTH, `Use ${MAX_PASSWORD_LENGTH} characters or fewer`)
  .refine(hasVisibleText, "Use more than just spaces");

const signUpInput = z.object({
  name: text(100),
  email,
  password: newPassword,
});

const logInInput = z.object({
  email,
  password: z.string("Enter your password").min(1, "Enter your password"),
});

// Generous, because many phones can share one mobile network address.
const SIGN_UP_LIMIT = {
  max: 20,
  minutes: 60,
  message: "Too many sign-ups from your network.",
};

/**
 * Creates an account and logs the person in.
 *
 * Email isn't set up yet, so `emailVerifiedAt` stays empty and nobody is asked to
 * verify. When email is built, this should send a verify link instead of starting a
 * session, and give the same answer whether or not the email has an account.
 *
 * `caller` comes from `callerFrom`. Changing the email each time doesn't avoid the limit.
 */
export async function signUp(input: unknown, caller: string): Promise<NewSession> {
  const { name, email, password } = parseInput(signUpInput, input);
  await countAttempt(`signup:${caller}`, SIGN_UP_LIMIT);

  const passwordHash = await hashPassword(password);
  const userId = new ObjectId();
  const now = new Date();

  try {
    return await withTransaction(async (transaction) => {
      await users().insertOne(
        {
          _id: userId,
          name,
          email,
          passwordHash,
          emailVerifiedAt: null,
          createdAt: now,
          updatedAt: now,
        },
        { session: transaction },
      );
      return startSession(userId, transaction);
    });
  } catch (error) {
    // The unique index decides, so two sign-ups at the same moment can't both win.
    if (error instanceof MongoServerError && error.code === 11000) {
      const message = "This email already has an account. Log in instead.";
      throw new AppError("CONFLICT", message, { email: message });
    }
    throw error;
  }
}

const LOGIN_LIMIT = { max: 5, minutes: 15, message: "Too many wrong attempts." };

// Stops one caller from trying many different emails. Generous for the same reason as
// sign-up.
const LOGIN_CALLER_LIMIT = {
  max: 100,
  minutes: 15,
  message: "Too many wrong attempts from your network.",
};

/**
 * Limits failures for each email, whether or not it has an account, and for each
 * caller. `caller` comes from `callerFrom`.
 */
export async function logIn(input: unknown, caller: string): Promise<NewSession> {
  const { email, password } = parseInput(logInInput, input);
  const emailKey = `login:${email}`;
  const callerKey = `login-from:${caller}`;
  await countAttempt(callerKey, LOGIN_CALLER_LIMIT);
  await countAttempt(emailKey, LOGIN_LIMIT);

  const user = await users().findOne({ email });
  const matches =
    password.length <= MAX_PASSWORD_LENGTH &&
    (await passwordMatches(user?.passwordHash ?? null, password));
  if (!user || !matches) {
    throw new AppError(
      "INVALID_LOGIN",
      "That email or password isn't right. Please try again.",
    );
  }
  await Promise.all([clearAttempts(emailKey), uncountAttempt(callerKey)]);
  return startSession(user._id);
}

/**
 * Makes other transactions that hold the same account wait their turn. Use it when a
 * rule covers everything one person has, such as having only one wedding.
 */
export async function holdAccount(
  userId: ObjectId,
  transaction: ClientSession,
): Promise<void> {
  await users().updateOne(
    { _id: userId },
    { $set: { updatedAt: new Date() } },
    { session: transaction },
  );
}

/** The names of these people, by ID. For the team module, which knows who may see them. */
export async function findNames(ids: ObjectId[]): Promise<Map<string, string>> {
  const found = await users()
    .find({ _id: { $in: ids } }, { projection: { name: 1 } })
    .toArray();
  return new Map(found.map(({ _id, name }) => [_id.toHexString(), name]));
}

/** The person a session token belongs to, or `null` if it is unknown or expired. */
export async function findUserByToken(token: string): Promise<User | null> {
  const userId = await findSessionUserId(token);
  if (!userId) return null;
  const user = await users().findOne(
    { _id: userId },
    { projection: { name: 1, email: 1 } },
  );
  return user && { id: user._id, name: user.name, email: user.email };
}
