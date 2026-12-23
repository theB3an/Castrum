import crypto from "node:crypto";
import type { Prisma, Session, User } from "@prisma/client";
import { prisma } from "../prisma";

const initialUsername = "castrum";
const hour = 3_600_000;

function duration(key: string, fallback: number, unit: number) {
  const value = Number(process.env[key] ?? fallback);
  if (!Number.isSafeInteger(value) || value < 1 || value * unit > 8.64e15 - Date.now()) {
    throw new Error(`Invalid ${key}. Expected a positive integer duration.`);
  }
  return value * unit;
}

const idle = duration("AUTH_IDLE_TIMEOUT_MINUTES", 30, 60_000);
const lifetime = duration("AUTH_SESSION_LIFETIME_HOURS", 24, hour);

// Node 24.7 introduced argon2.
const { argon2 } = crypto;

const params = { memory: 65536, passes: 3, parallelism: 1, tagLength: 32 };
const prefix = `$argon2id$v=19$m=${params.memory},t=${params.passes},p=${params.parallelism}$`;

function derive(message: string, nonce: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    argon2("argon2id", { ...params, message, nonce }, (error, tag) =>
      error ? reject(error) : resolve(tag));
  });
}

const encode = (bytes: Buffer) => bytes.toString("base64").replace(/=+$/, "");

async function hashPassword(password: string) {
  const salt = crypto.randomBytes(16);
  const tag = await derive(password, salt);
  return `${prefix}${encode(salt)}$${encode(tag)}`;
}

async function matches(hash: string, password: string) {
  if (!hash.startsWith(prefix) || password.length > 256) return false;
  const [salt, tag] = hash.slice(prefix.length).split("$");
  const actual = await derive(password, Buffer.from(salt, "base64"));
  const expected = Buffer.from(tag, "base64");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export class PasswordError extends Error {}

export type SessionInfo = {
  token: string;
  mustChange: boolean;
  idleExpiresAt: number;
  absoluteExpiresAt: number;
  lastLogin: string | null;
};

function digest(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function info(token: string, row: Session, mustChange: boolean): SessionInfo {
  return {
    token, mustChange,
    idleExpiresAt: row.idleExpiresAt.getTime(),
    absoluteExpiresAt: row.absoluteExpiresAt.getTime(),
    lastLogin: row.previousLogin?.toISOString() ?? null,
  };
}

async function issue(tx: Prisma.TransactionClient, user: User, previousLogin: Date | null) {
  const token = crypto.randomBytes(32).toString("base64url");
  const now = Date.now();
  const absolute = Math.min(now + lifetime, user.temporaryExpiresAt?.getTime() ?? Infinity);
  const row = await tx.session.create({
    data: {
      userId: user.id,
      tokenHash: digest(token),
      previousLogin,
      idleExpiresAt: new Date(Math.min(now + idle, absolute)),
      absoluteExpiresAt: new Date(absolute),
    },
  });
  return info(token, row, user.temporaryExpiresAt !== null);
}

// Expensive hashing stays outside transactions. Serialize issuance and revocation
// on the user row, then recheck credentials in case a reset raced verification.
async function lockUser(tx: Prisma.TransactionClient, user: User) {
  const [locked] = await tx.$queryRaw<User[]>`SELECT * FROM "User" WHERE id = ${user.id} FOR UPDATE`;
  if (!locked || locked.passwordHash !== user.passwordHash ||
      (locked.temporaryExpiresAt && locked.temporaryExpiresAt.getTime() <= Date.now())) return null;
  return locked;
}

export async function login(name: string, password: string) {
  const user = await prisma.user.findUnique({ where: { username: name } });
  if (!user || !await matches(user.passwordHash, password)) return null;

  return prisma.$transaction(async tx => {
    const locked = await lockUser(tx, user);
    if (!locked) return null;
    const now = new Date();
    await tx.user.update({ where: { id: user.id }, data: { lastLogin: now } });
    await tx.session.deleteMany({ where: { userId: user.id, idleExpiresAt: { lte: now } } });
    await tx.userChange.create({ data: { userId: user.id, action: "login" } });
    return issue(tx, locked, locked.lastLogin);
  });
}

function active(token: string) {
  const now = new Date();
  return {
    tokenHash: digest(token),
    idleExpiresAt: { gt: now },
    absoluteExpiresAt: { gt: now },
    user: { OR: [{ temporaryExpiresAt: null }, { temporaryExpiresAt: { gt: now } }] },
  };
}

export async function lookup(token: string) {
  if (!token) return null;
  const row = await prisma.session.findUnique({
    where: active(token),
    include: { user: { select: { username: true, temporaryExpiresAt: true } } },
  });
  return row ? { ...info(token, row, row.user.temporaryExpiresAt !== null), userId: row.userId, username: row.user.username } : null;
}

export async function touch(token: string) {
  const session = await lookup(token);
  if (!session) return null;
  const expires = Math.min(Date.now() + idle, session.absoluteExpiresAt);
  const updated = await prisma.session.updateMany({
    where: active(token), data: { idleExpiresAt: new Date(expires) },
  });
  return updated.count ? { ...session, idleExpiresAt: expires } : null;
}

export async function changePassword(token: string, current: string, next: string) {
  const session = await prisma.session.findUnique({ where: active(token), include: { user: true } });
  if (!session) return null;
  const { user } = session;
  if (!user.temporaryExpiresAt && !await matches(user.passwordHash, current)) return null;
  const length = Array.from(next).length;
  if (length < 12 || length > 128) {
    throw new PasswordError("Use a password with 12 to 128 characters.");
  }
  if (await matches(user.passwordHash, next)) {
    throw new PasswordError("Choose a password different from your current password.");
  }
  const passwordHash = await hashPassword(next);
  return prisma.$transaction(async tx => {
    if (!await lockUser(tx, user)) return null;
    const revoked = await tx.session.deleteMany({ where: active(token) });
    if (!revoked.count) return null;
    const updated = await tx.user.update({
      where: { id: user.id }, data: { passwordHash, temporaryExpiresAt: null },
    });
    await tx.session.deleteMany({ where: { userId: user.id } });
    await tx.userChange.create({ data: { userId: user.id, action: "change_password" } });
    return issue(tx, updated, session.previousLogin);
  });
}

export async function logout(token: string, all: boolean) {
  if (!all) {
    await prisma.session.deleteMany({ where: { tokenHash: digest(token) } });
    return;
  }
  await prisma.$transaction(async tx => {
    const row = await tx.session.findUnique({ where: active(token), include: { user: true } });
    if (row && await lockUser(tx, row.user) && await tx.session.findUnique({ where: active(token) })) {
      await tx.session.deleteMany({ where: { userId: row.userId } });
    }
  });
}

export const validUsername = (value: string) => /^[a-z][a-z0-9._-]{2,31}$/.test(value);

function temporaryCredentials() {
  const password = crypto.randomBytes(15).toString("base64url");
  return { password, expiresAt: new Date(Date.now() + 24 * hour) };
}

export async function createAccount(username: string) {
  if (!validUsername(username)) return { error: "Use 3 to 32 lowercase letters, numbers, dots, hyphens or underscores; start with a letter." };
  const { password, expiresAt } = temporaryCredentials();
  const created = await prisma.user.createMany({
    data: [{ username, passwordHash: await hashPassword(password), temporaryExpiresAt: expiresAt }],
    skipDuplicates: true,
  });
  return created.count ? { username, password } : { error: "That username is already in use." };
}

// Called only by the container entrypoint and local recovery command.
export async function provision(reset: boolean, username = initialUsername) {
  if (!reset) {
    if (await prisma.user.findUnique({ where: { username } })) return null;
    const result = await createAccount(username);
    return result.username && result.password ? { username: result.username, password: result.password } : null;
  }
  if (!validUsername(username)) throw new Error("Invalid username.");
  if (!await prisma.user.findUnique({ where: { username } })) throw new Error("Unknown username.");
  const { password, expiresAt } = temporaryCredentials();
  const data = { passwordHash: await hashPassword(password), temporaryExpiresAt: expiresAt };
  await prisma.$transaction(async tx => {
    const user = await tx.user.update({ where: { username }, data });
    await tx.agentToken.updateMany({ where: { agent: { ownerId: user.id }, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.session.deleteMany({ where: { userId: user.id } });
  });
  return { username, password };
}
