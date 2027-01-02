import "server-only";
import { type ClientSession, MongoServerError, ObjectId } from "mongodb";
import { z } from "zod";
import { getCollection, withTransaction } from "@/lib/db/client";
import { clearAttempts, countAttempt, uncountAttempt } from "@/lib/rate-limits";
import { AppError, logUnexpected } from "@/lib/result";
import { parseInput, text } from "@/lib/validation";
import { EmailError, sendEmail } from "@/modules/email/email";
import { resetEmail } from "@/modules/email/messages";
import { hasVisibleText } from "@/lib/visible-text";
import { hashPassword, passwordMatches } from "./passwords";
import {
  endAllSessions,
  findSessionUserId,
  type NewSession,
  startSession,
} from "./sessions";
import {
  createLinkToken,
  deleteLinks,
  findLinkOwner,
  forgetLink,
  linkEnded,
  spendLink,
} from "./tokens";

type UserRecord = {
  name: string;
  email: string;
  passwordHash: string | null; // empty until the person sets up their login
  emailVerifiedAt: Date | null;
  /** Weddings whose team removed the person, until they close the message about it. */
  removedFrom?: ObjectId[];
  createdAt: Date;
  updatedAt: Date;
};

export type User = { id: ObjectId; name: string; email: string };

const users = () => getCollection<UserRecord>("users");

export const email = z
  .string("Enter your email")
  .trim()
  .toLowerCase()
  .min(1, "Enter your email")
  .max(254, "Use 254 characters or fewer")
  .pipe(z.email("Enter a valid email, like you@example.com"));

// Passwords are never trimmed. The upper limit stops huge inputs from tying up the server.
const MAX_PASSWORD_LENGTH = 200;

export const newPassword = z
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
 * Nobody is asked to confirm their email yet, so `emailVerifiedAt` stays empty until the
 * person uses a link that was emailed to them. When that step is built, this should send
 * a verify link instead of starting a session, and give the same answer whether or not
 * the email has an account.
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

const wrongLogin = () =>
  new AppError("INVALID_LOGIN", "That email or password isn't right. Please try again.");

/** A login whose password was right a moment ago. */
export type CheckedLogin = { userId: ObjectId; passwordHash: string };

export async function logIn(input: unknown, caller: string): Promise<NewSession> {
  const login = await checkLogin(input, caller);
  return withTransaction((transaction) => startLogin(login, transaction));
}

/**
 * Checks an email and password. Follow it with `startLogin`. It limits failures for each
 * email, whether or not it has an account, and for each caller. `caller` comes from
 * `callerFrom`.
 */
export async function checkLogin(input: unknown, caller: string): Promise<CheckedLogin> {
  const { email, password } = parseInput(logInInput, input);
  const emailKey = `login:${email}`;
  const callerKey = `login-from:${caller}`;
  await countAttempt(callerKey, LOGIN_CALLER_LIMIT);
  await countAttempt(emailKey, LOGIN_LIMIT);

  const user = await users().findOne({ email });
  const matches =
    password.length <= MAX_PASSWORD_LENGTH &&
    (await passwordMatches(user?.passwordHash ?? null, password));
  if (!user?.passwordHash || !matches) throw wrongLogin();
  await Promise.all([clearAttempts(emailKey), uncountAttempt(callerKey)]);
  return { userId: user._id, passwordHash: user.passwordHash };
}

/**
 * Starts the session, unless the password changed since it was checked. Changing the
 * account's record makes this and a password reset wait for each other, so the reset
 * can't miss a login that is just starting.
 */
export async function startLogin(
  { userId, passwordHash }: CheckedLogin,
  transaction: ClientSession,
): Promise<NewSession> {
  const { matchedCount } = await users().updateOne(
    { _id: userId, passwordHash },
    { $set: { updatedAt: new Date() } },
    { session: transaction },
  );
  if (matchedCount === 0) throw wrongLogin();
  return startSession(userId, transaction);
}

// The first limit protects one person's inbox. The second stops one caller from trying
// many emails, and is generous for the same reason as sign-up.
const RESET_LIMIT = { max: 3, minutes: 60, message: "Too many reset emails." };
const RESET_CALLER_LIMIT = {
  max: 20,
  minutes: 60,
  message: "Too many reset emails from your network.",
};

/**
 * Checks and counts a request for a reset link, and returns the email it is for. The
 * answer is the same whether or not the email has an account. Send the link afterwards
 * with `sendResetLink`, once the person has their answer, so its speed says nothing either.
 */
export async function requestPasswordReset(
  input: unknown,
  caller: string,
): Promise<string> {
  const { email: address } = parseInput(z.object({ email }), input);
  await countAttempt(`reset-from:${caller}`, RESET_CALLER_LIMIT);
  await countAttempt(`reset:${address}`, RESET_LIMIT);
  return address;
}

/** Sends nothing when the email has no account. Never throws: nobody is waiting for it. */
export async function sendResetLink(address: string): Promise<void> {
  try {
    const user = await users().findOne({ email: address }, { projection: { _id: 1 } });
    if (!user) return;
    const token = await createLinkToken(user._id, "reset");
    try {
      await sendEmail(resetEmail(address, token));
    } catch (error) {
      // An email that may have arrived must not hold a dead link.
      if (!(error instanceof EmailError && error.mayHaveArrived)) await forgetLink(token);
      throw error;
    }
  } catch (error) {
    logUnexpected(error);
  }
}

/** Whether a reset link still works. Opening its page doesn't use it up. */
export async function canResetPassword(token: unknown): Promise<boolean> {
  return (await findLinkOwner(token, "reset")) !== null;
}

/**
 * Saves a new password, logs the person out everywhere else, and starts a new session.
 * The link came by email, so using it also confirms the email.
 */
export async function resetPassword(input: unknown): Promise<NewSession> {
  const { token, password } = parseInput(
    z.object({ token: z.string(), password: newPassword }),
    input,
  );
  if (!(await canResetPassword(token))) throw linkEnded(); // before the slow hashing
  const passwordHash = await hashPassword(password);
  const { session, address } = await withTransaction(async (transaction) => {
    const userId = await spendLink(token, "reset", transaction);
    const user = await users().findOne({ _id: userId }, { session: transaction });
    if (!user) throw linkEnded();
    await replacePassword(userId, passwordHash, transaction);
    return { session: await startSession(userId, transaction), address: user.email };
  });
  // Someone who forgot their password has often used up their tries.
  await clearAttempts(`login:${address}`).catch(logUnexpected);
  return session;
}

/** Only after a link from an email was used, which also proves who owns the email. */
async function replacePassword(
  userId: ObjectId,
  passwordHash: string,
  transaction: ClientSession,
): Promise<void> {
  const now = new Date();
  await users().updateOne(
    { _id: userId },
    { $set: { passwordHash, emailVerifiedAt: now, updatedAt: now } },
    { session: transaction },
  );
  await endAllSessions(userId, transaction);
  await deleteLinks(userId, "reset", transaction);
}

/** An account, for the team module. `isConfirmed` means its owner proved the email. */
export type Account = { id: ObjectId; name: string; isConfirmed: boolean };

export async function findAccount(
  address: string,
  transaction?: ClientSession,
): Promise<Account | null> {
  const user = await users().findOne(
    { email: address },
    { projection: { name: 1, emailVerifiedAt: 1 }, session: transaction },
  );
  return (
    user && {
      id: user._id,
      name: user.name,
      isConfirmed: Boolean(user.emailVerifiedAt),
    }
  );
}

/**
 * Gives the owner of an email their account, once they used a link sent to it. A new
 * person gets one with this `id` and `name`. If someone signed up with the email before
 * without confirming it, the new password replaces theirs and logs them out.
 */
export async function claimAccount(
  { id, name, address }: { id: ObjectId; name: string; address: string },
  passwordHash: string,
  transaction: ClientSession,
): Promise<Account> {
  const account = await findAccount(address, transaction);
  if (account) {
    await replacePassword(account.id, passwordHash, transaction);
    return { ...account, isConfirmed: true };
  }
  const now = new Date();
  await users().insertOne(
    {
      _id: id,
      name,
      email: address,
      passwordHash,
      emailVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    },
    { session: transaction },
  );
  return { id, name, isConfirmed: true };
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

/** These three are for the team module, which decides when someone has to be told. */
export async function noteRemoval(
  userId: ObjectId,
  weddingId: ObjectId,
  transaction: ClientSession,
): Promise<void> {
  await users().updateOne(
    { _id: userId },
    { $addToSet: { removedFrom: weddingId }, $set: { updatedAt: new Date() } },
    { session: transaction },
  );
}

export async function listRemovals(userId: ObjectId): Promise<ObjectId[]> {
  const user = await users().findOne({ _id: userId }, { projection: { removedFrom: 1 } });
  return user?.removedFrom ?? [];
}

export async function forgetRemovals(
  userId: ObjectId,
  weddingIds: ObjectId[],
  transaction?: ClientSession,
): Promise<void> {
  await users().updateOne(
    { _id: userId },
    { $pullAll: { removedFrom: weddingIds }, $set: { updatedAt: new Date() } },
    { session: transaction },
  );
}

/**
 * The names and emails of these people, by ID. For the team module, which knows who may
 * see them.
 */
export async function findPeople(
  ids: ObjectId[],
  transaction?: ClientSession,
): Promise<Map<string, { name: string; email: string }>> {
  const found = await users()
    .find(
      { _id: { $in: ids } },
      { projection: { name: 1, email: 1 }, session: transaction },
    )
    .toArray();
  return new Map(
    found.map(({ _id, name, email }) => [_id.toHexString(), { name, email }]),
  );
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
