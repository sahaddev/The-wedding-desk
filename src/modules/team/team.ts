import "server-only";
import { type ClientSession, MongoServerError, ObjectId, type WithId } from "mongodb";
import { z } from "zod";
import { withTransaction } from "@/lib/db/client";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { countAttempt, uncountAttempt } from "@/lib/rate-limits";
import { AppError, logUnexpected } from "@/lib/result";
import { parseInput, text } from "@/lib/validation";
import {
  type Account,
  checkLogin,
  claimAccount,
  email,
  findAccount,
  findPeople,
  forgetRemovals,
  listRemovals,
  newPassword,
  noteRemoval,
  startLogin,
} from "@/modules/auth/accounts";
import { hashPassword } from "@/modules/auth/passwords";
import { type NewSession, startSession } from "@/modules/auth/sessions";
import {
  createLinkToken,
  deleteLinks,
  findLinkOwner,
  forgetLink,
  LINK_LIFETIME_MS,
  linkEnded,
  spendLink,
} from "@/modules/auth/tokens";
import { EmailError, sendEmail } from "@/modules/email/email";
import { type Couple, inviteEmail } from "@/modules/email/messages";
import { relinkMember, unlinkMember } from "@/modules/tasks/records";
import { readCoupleNames } from "@/modules/weddings/weddings";
import {
  holdTeam,
  isCreator,
  listTeam,
  type Membership,
  memberships,
  type Role,
} from "./memberships";
import { type MemberStatus, type Outcome, ROLE_NAMES, type TeamMember } from "./types";

const BY_IMPORTANCE: readonly Role[] = ["bride", "groom", "admin", "manager"];

const mainRole = ({ roles }: Pick<Membership, "roles">): Role =>
  BY_IMPORTANCE.find((role) => roles.includes(role)) ?? "manager";
const isCouple = (role: Role) => role === "bride" || role === "groom";
const hasFullAccess = (member: Membership) =>
  !member.invite && hasPermission(member.roles, "teamMembers");

const personGone = () =>
  new AppError("NOT_FOUND", "That person isn’t in the team any more.");

/** Everyone in the team, for people with full access only. */
export async function getTeam(
  userId: ObjectId,
  weddingId: ObjectId,
  now = new Date(),
): Promise<TeamMember[]> {
  const access = await requirePermission(userId, weddingId, "teamMembers");
  const team = await listTeam(access.weddingId);
  const people = await findPeople(team.map((member) => member.userId));
  return team.flatMap((member) => {
    const person = member.invite ?? people.get(member.userId.toHexString());
    if (!person) return [];
    return [
      {
        id: member.userId.toHexString(),
        name: person.name,
        email: person.email,
        role: mainRole(member),
        status: statusOf(member, now),
        isYou: member.userId.equals(userId),
        isCreator: isCreator(member),
        canRemove: removalProblem(member, team, userId) === null,
      },
    ];
  });
}

function statusOf({ invite }: Membership, now: Date): MemberStatus {
  if (!invite) return "joined";
  if (!invite.sentAt) return "unsent";
  const age = now.getTime() - invite.sentAt.getTime();
  return age < LINK_LIFETIME_MS.setup ? "invited" : "expired";
}

/**
 * Why `byId` can't take someone out of the team, or `null` if they can. Only the wedding's
 * creator can remove a bride or groom, in case the wrong person joined as one. Until they
 * join, their email can be corrected instead. Nobody can remove the creator.
 */
function removalProblem(
  member: Membership,
  team: Membership[],
  byId: ObjectId,
): string | null {
  const isSelf = member.userId.equals(byId);
  if (isCreator(member) && !isSelf) {
    return "The person who created this wedding can’t be removed.";
  }
  if (isCouple(mainRole(member))) {
    if (isSelf) return "The bride and groom can’t leave their own wedding.";
    const creator = team.find(isCreator);
    if (!creator?.userId.equals(byId)) {
      return "Only the person who created this wedding can remove the bride or groom.";
    }
    if (member.invite) return "They haven’t joined yet. Correct their email instead.";
  }
  // Everyone who joined has a password, so having joined is enough.
  const isNeeded = !team.some(
    (other) => hasFullAccess(other) && !other.userId.equals(member.userId),
  );
  return isNeeded
    ? "Nobody else who has joined could manage this wedding, so they can’t be removed."
    : null;
}

function checkRemoval(...change: Parameters<typeof removalProblem>) {
  const problem = removalProblem(...change);
  if (problem) throw new AppError("CONFLICT", problem);
}

const INVITER_LIMIT = { max: 20, minutes: 60, message: "You’ve sent many invites." };
const WEDDING_LIMIT = {
  max: 50,
  minutes: 24 * 60,
  message: "This wedding has sent many invites today.",
};
// Protects one inbox from everyone, also from invites to many different weddings.
const RECIPIENT_LIMIT = {
  max: 5,
  minutes: 24 * 60,
  message: "This email address has been sent enough invites for now.",
};

/** Counts an invite before the work, and takes it back if no email can have gone out. */
async function countingInvite(
  userId: ObjectId,
  weddingId: ObjectId,
  to: string,
  work: () => Promise<Outcome>,
): Promise<Outcome> {
  const counted: string[] = [];
  const count = (key: string, limit: typeof INVITER_LIMIT) => {
    counted.push(key);
    return countAttempt(key, limit);
  };
  let isSpent = false;
  try {
    await count(`invite-by:${userId.toHexString()}`, INVITER_LIMIT);
    await count(`invite-in:${weddingId.toHexString()}`, WEDDING_LIMIT);
    await count(`invite-to:${to}`, RECIPIENT_LIMIT);
    const outcome = await work();
    isSpent = outcome.delivery !== "failed";
    return outcome;
  } finally {
    if (!isSpent)
      await Promise.all(counted.map((key) => uncountAttempt(key))).catch(logUnexpected);
  }
}

/**
 * Runs a change to the team. The check inside also stops someone who was removed at this
 * very moment, and `team` is what is saved right now.
 */
async function changeTeam<T>(
  userId: ObjectId,
  weddingId: ObjectId,
  work: (team: WithId<Membership>[], transaction: ClientSession) => Promise<T>,
): Promise<T> {
  return withTransaction(async (transaction) => {
    await holdTeam(weddingId, transaction);
    const team = await listTeam(weddingId, transaction);
    if (!team.some((member) => hasFullAccess(member) && member.userId.equals(userId))) {
      throw new AppError("NOT_ALLOWED", "Your role doesn’t allow this.");
    }
    return work(team, transaction);
  });
}

const newMember = z.object({
  // Chosen by the browser, so sending the same form again can't add someone twice.
  requestId: z.string().regex(/^[0-9a-f]{24}$/),
  role: z.enum(["bride", "groom", "admin", "manager"], "Choose a role"),
  name: text(100).transform((name) => name.replace(/\s+/g, " ")),
  email,
});

/** What the transaction saved, for the email that follows it. */
type Placed = { member: Membership; token: string };

/**
 * Invites someone and emails them. They are in the team only once they accept with the
 * link in the email. The answer is the same whether or not the address has an account.
 */
export async function addMember(
  userId: ObjectId,
  weddingId: ObjectId,
  input: unknown,
): Promise<Outcome> {
  const access = await requirePermission(userId, weddingId, "teamMembers");
  const { requestId, role, name, email: to } = parseInput(newMember, input);

  const earlier = await findEarlier(access.weddingId, requestId, { role, email: to });
  if (earlier) return earlier;

  return countingInvite(userId, access.weddingId, to, async () => {
    const placed = await orRoleTaken(() =>
      changeTeam(userId, access.weddingId, async (team, transaction) => {
        if (isCouple(role) && team.some(({ roles }) => roles.includes(role))) {
          throw roleTaken(role);
        }
        const now = new Date();
        return place(
          team,
          {
            weddingId: access.weddingId,
            userId: new ObjectId(),
            roles: [role],
            invite: { name, email: to, sentAt: null },
            requestId,
            createdAt: now,
            updatedAt: now,
          },
          transaction,
        );
      }),
    );
    return announce(userId, placed, to);
  });
}

/** The answer to a form that arrived before, when its first answer got lost. */
async function findEarlier(
  weddingId: ObjectId,
  requestId: string,
  { role, email: to }: { role: Role; email: string },
): Promise<Outcome | null> {
  const member = await memberships().findOne({ weddingId, requestId });
  if (!member) return null;
  const people = await findPeople([member.userId]);
  const person = member.invite ?? people.get(member.userId.toHexString());
  if (!person) return null;
  if (person.email !== to || !member.roles.includes(role)) {
    throw new AppError(
      "INVALID_INPUT",
      `${person.name} was already added. Close this to see them in the list.`,
    );
  }
  const isUnsent = member.invite && !member.invite.sentAt;
  return { email: to, delivery: isUnsent ? "failed" : "sent" };
}

/** Saves an invite, unless the person is in the team or invited already. */
async function place(
  team: Membership[],
  member: Membership,
  transaction: ClientSession,
): Promise<Placed> {
  const to = member.invite!.email;
  const account = await findAccount(to, transaction);
  const existing = team.find(({ userId, invite }) =>
    invite ? invite.email === to : account?.id.equals(userId),
  );
  if (existing) {
    const message = existing.invite
      ? `This email is already invited as ${ROLE_NAMES[mainRole(existing)].toLowerCase()}`
      : `This person is already in the team as ${ROLE_NAMES[mainRole(existing)].toLowerCase()}`;
    throw new AppError("CONFLICT", message, { email: message });
  }
  await memberships().insertOne({ ...member }, { session: transaction });
  const token = await createLinkToken(member.userId, "setup", transaction);
  return { member, token };
}

const roleTaken = (role: Role) => {
  const message = `This wedding already has a ${role}`;
  return new AppError("CONFLICT", message, { role: message });
};

/** The unique indexes decide when two people add a bride at the same moment. */
async function orRoleTaken<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      throw new AppError(
        "CONFLICT",
        "Someone else changed the team just now. Close this to see the list, then try again.",
      );
    }
    throw error;
  }
}

/** Sends the email after everything is saved, and notes whether it went out. */
async function announce(
  userId: ObjectId,
  { member, token }: Placed,
  to: string,
): Promise<Outcome> {
  const { weddingId } = member;
  let delivery: Outcome["delivery"] = "failed";
  try {
    const [couple, people] = await Promise.all([
      readCoupleNames(weddingId),
      findPeople([userId]),
    ]);
    const inviter = people.get(userId.toHexString())?.name ?? "Someone";
    const message = inviteEmail({ to, role: mainRole(member), inviter, couple }, token);
    delivery = await sendEmail(message);
  } catch (error) {
    logUnexpected(error);
    if (error instanceof EmailError && error.mayHaveArrived) delivery = "unsure";
  }
  try {
    if (delivery === "failed") {
      await forgetLink(token);
    } else {
      const now = new Date();
      await memberships().updateOne(
        { weddingId, userId: member.userId, "invite.email": to },
        { $set: { "invite.sentAt": now, updatedAt: now } },
      );
    }
  } catch (error) {
    logUnexpected(error);
  }
  return { email: to, delivery };
}

/** Finds an invited person, or says why there is no invite any more. */
function findInvited(team: Membership[], memberId: ObjectId) {
  const member = team.find((one) => one.userId.equals(memberId));
  if (!member) throw personGone();
  if (!member.invite) {
    throw new AppError(
      "CONFLICT",
      "They have already joined, so there is nothing to send.",
    );
  }
  return { ...member, invite: member.invite };
}

/** Emails a new link. Links sent before keep working until one of them is used. */
export async function resendInvite(
  userId: ObjectId,
  weddingId: ObjectId,
  memberId: ObjectId,
): Promise<Outcome> {
  const access = await requirePermission(userId, weddingId, "teamMembers");
  const { invite } = findInvited(await listTeam(access.weddingId), memberId);
  return countingInvite(userId, access.weddingId, invite.email, async () => {
    const placed = await changeTeam(
      userId,
      access.weddingId,
      async (team, transaction) => {
        const member = findInvited(team, memberId);
        if (member.invite.email !== invite.email) {
          throw new AppError("CONFLICT", "Someone else corrected this email just now.");
        }
        return { member, token: await createLinkToken(memberId, "setup", transaction) };
      },
    );
    return announce(userId, placed, invite.email);
  });
}

/**
 * Fixes a wrong email of the bride or groom, until they have joined. Links sent to the
 * wrong address stop working. `opened` is the email that the person saw.
 */
export async function correctCoupleEmail(
  userId: ObjectId,
  weddingId: ObjectId,
  memberId: ObjectId,
  input: unknown,
): Promise<Outcome> {
  const access = await requirePermission(userId, weddingId, "teamMembers");
  const wanted = parseInput(z.object({ email, opened: z.string() }), input);
  const to = wanted.email;

  const check = (team: Membership[]) => {
    const member = team.find((one) => one.userId.equals(memberId));
    if (!member) throw personGone();
    if (!isCouple(mainRole(member))) {
      throw new AppError("NOT_ALLOWED", "Only the bride’s or groom’s email can change.");
    }
    if (!member.invite) {
      throw new AppError(
        "CONFLICT",
        "They have already joined, so the email can’t change.",
      );
    }
    if (member.invite.email !== wanted.opened && member.invite.email !== to) {
      throw new AppError(
        "CONFLICT",
        `Someone else changed this email to ${member.invite.email}. Nothing was saved.`,
      );
    }
    return { ...member, invite: member.invite };
  };

  const seen = check(await listTeam(access.weddingId)).invite;
  // The same form arrived again after its first answer got lost.
  if (seen.email === to && to !== wanted.opened && seen.sentAt) {
    return { email: to, delivery: "sent" };
  }

  return countingInvite(userId, access.weddingId, to, async () => {
    const placed = await orRoleTaken(() =>
      changeTeam(userId, access.weddingId, async (team, transaction) => {
        const { _id, ...member } = check(team) as WithId<Membership>;
        await memberships().deleteOne({ _id }, { session: transaction });
        await deleteLinks(memberId, "setup", transaction);
        const others = team.filter((one) => !one.userId.equals(memberId));
        const invite = { name: member.invite!.name, email: to, sentAt: null };
        return place(others, { ...member, invite, updatedAt: new Date() }, transaction);
      }),
    );
    return announce(userId, placed, to);
  });
}

/**
 * Removes someone, or takes back their invite. `removalProblem` says who may do that. Their access ends at once,
 * because every page and change checks the membership. Their tasks keep the name.
 */
export async function removeMember(
  userId: ObjectId,
  weddingId: ObjectId,
  memberId: ObjectId,
): Promise<void> {
  const access = await requirePermission(userId, weddingId, "teamMembers");
  await changeTeam(userId, access.weddingId, async (team, transaction) => {
    const member = team.find((one) => one.userId.equals(memberId));
    if (!member) return; // already removed, such as by a second click
    checkRemoval(member, team, userId);
    await memberships().deleteOne({ _id: member._id }, { session: transaction });
    await deleteLinks(memberId, "setup", transaction);
    await unlinkMember(access.weddingId, memberId, transaction);
    if (!member.invite && !memberId.equals(userId)) {
      await noteRemoval(memberId, access.weddingId, transaction);
    }
  });
}

/** A wedding whose team someone else took the person out of. */
export type Removal = { weddingId: string; couple: Couple };

/** What to tell the person about, until they close the message. */
export async function getRemovals(userId: ObjectId): Promise<Removal[]> {
  const weddingIds = await listRemovals(userId);
  return Promise.all(
    weddingIds.map(async (id) => ({
      weddingId: id.toHexString(),
      couple: await readCoupleNames(id),
    })),
  );
}

/**
 * Takes the person themselves out of a team, whatever their role. Only the couple and the
 * last person who could manage the wedding have to stay.
 */
export async function leaveTeam(userId: ObjectId, weddingId: ObjectId): Promise<void> {
  await withTransaction(async (transaction) => {
    await holdTeam(weddingId, transaction);
    const team = await listTeam(weddingId, transaction);
    const me = team.find((one) => !one.invite && one.userId.equals(userId));
    if (!me) return; // already left, such as by a second click
    checkRemoval(me, team, userId);
    await memberships().deleteOne({ _id: me._id }, { session: transaction });
    await unlinkMember(weddingId, userId, transaction);
  });
}

/**
 * How an invited person accepts. `new`: they have no account, so they choose a password.
 * `replace`: they choose one too, because nobody has proved yet who owns the email of
 * their account. The page says that it replaces the old one. `login`: their account is
 * confirmed, so they type its password. `ready`: they are logged in with it already.
 */
const WAYS = ["new", "replace", "login", "ready"] as const;

const wayFor = (account: Account | null, viewerId?: ObjectId): OpenInvite["way"] => {
  if (!account) return "new";
  if (!account.isConfirmed) return "replace";
  return viewerId?.equals(account.id) ? "ready" : "login";
};

/** What the page of a setup link shows. */
export type OpenInvite = {
  couple: Couple;
  role: Role;
  email: string;
  way: (typeof WAYS)[number];
};

/**
 * Reads a setup link without using it up, or `null` once it has ended. `viewerId` is the
 * person who is logged in, if any.
 */
export async function openInvite(
  token: unknown,
  viewerId?: ObjectId,
): Promise<OpenInvite | null> {
  const invitedId = await findLinkOwner(token, "setup");
  const member =
    invitedId &&
    (await memberships().findOne({ userId: invitedId, invite: { $ne: null } }));
  if (!member?.invite) return null;
  const [couple, account] = await Promise.all([
    readCoupleNames(member.weddingId),
    findAccount(member.invite.email),
  ]);
  return {
    couple,
    role: mainRole(member),
    email: member.invite.email,
    way: wayFor(account, viewerId),
  };
}

const accountChanged = () =>
  new AppError("CONFLICT", "Your account changed just now. Please try again.");

/**
 * Uses a setup link: the invited person accepts and joins the team. The link alone never
 * opens a confirmed account. `session` is empty if the person is logged in already.
 */
export async function joinWedding(
  input: unknown,
  { caller, viewerId }: { caller: string; viewerId?: ObjectId },
  retry = true,
): Promise<{ weddingId: string; userId: ObjectId; session: NewSession | null }> {
  const { token, way } = parseInput(
    z.object({ token: z.string(), way: z.enum(WAYS) }),
    input,
  );
  const opened = await openInvite(token, viewerId);
  if (!opened) throw linkEnded();
  // The page asked for the wrong thing, such as a new password for a confirmed account.
  // Someone who logged in elsewhere in the meantime no longer needs to type theirs.
  const isReady = opened.way === "ready" && way === "login";
  if (opened.way !== way && !isReady) throw accountChanged();

  const newHash =
    way === "new" || way === "replace"
      ? await hashPassword(
          parseInput(z.object({ password: newPassword }), input).password,
        )
      : null;
  const login =
    way === "login" && !isReady
      ? await checkLogin({ ...Object(input), email: opened.email }, caller)
      : null;
  try {
    return await withTransaction(async (transaction) => {
      const invitedId = await spendLink(token, "setup", transaction);
      const member = await memberships().findOne(
        { userId: invitedId, invite: { $ne: null } },
        { session: transaction },
      );
      if (!member?.invite) throw linkEnded();
      const { name, email: address } = member.invite;
      const account = await findAccount(address, transaction);

      let person = account;
      let session: NewSession | null = null;
      if (newHash) {
        // Nobody's password is replaced unless the page said so.
        if (wayFor(account) !== way) throw accountChanged();
        person = await claimAccount(
          { id: invitedId, name, address },
          newHash,
          transaction,
        );
        session = await startSession(person.id, transaction);
      } else if (login) {
        session = await startLogin(login, transaction);
      }
      const acceptedBy = newHash ? person?.id : (login?.userId ?? viewerId);
      if (!person || !acceptedBy?.equals(person.id)) throw accountChanged();

      await memberships().updateOne(
        { _id: member._id },
        { $set: { userId: person.id, invite: null, updatedAt: new Date() } },
        { session: transaction },
      );
      await relinkMember(
        member.weddingId,
        invitedId,
        { userId: person.id, name: person.name },
        transaction,
      );
      await forgetRemovals(person.id, [member.weddingId], transaction);
      return { weddingId: member.weddingId.toHexString(), userId: person.id, session };
    });
  } catch (error) {
    // Someone signed up with this email at the same moment. Now their account is there.
    const collided = error instanceof MongoServerError && error.code === 11000;
    if (collided && retry) return joinWedding(input, { caller, viewerId }, false);
    throw error;
  }
}
