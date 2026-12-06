import { prisma } from "@/lib/db";

/**
 * Account-level login lockout shared by the website and the Telegram bot.
 *
 * Three consecutive wrong credentials lock the account for one hour. A
 * successful login (on either surface) clears the counter and any expired lock
 * is discarded lazily on the next attempt.
 */
export const MAX_FAILED_LOGIN_ATTEMPTS = 3;
export const LOGIN_LOCK_MS = 60 * 60_000;

export type LoginLockState = {
  locked: boolean;
  retryAfterSeconds: number;
  failedAttempts: number;
  remainingAttempts: number;
};

type LockRow = {
  failedLoginAttempts: number;
  lockedUntil: Date | null;
};

export function loginLockState(user: LockRow, now = Date.now()): LoginLockState {
  if (user.lockedUntil) {
    const remaining = user.lockedUntil.getTime() - now;
    if (remaining > 0) {
      return {
        locked: true,
        retryAfterSeconds: Math.max(1, Math.ceil(remaining / 1000)),
        failedAttempts: user.failedLoginAttempts,
        remainingAttempts: 0,
      };
    }
  }

  return {
    locked: false,
    retryAfterSeconds: 0,
    failedAttempts: user.failedLoginAttempts,
    remainingAttempts: Math.max(0, MAX_FAILED_LOGIN_ATTEMPTS - user.failedLoginAttempts),
  };
}

/**
 * Drops an expired lock before a new attempt so the next three failures start
 * a fresh one-hour window. Returns the current row unchanged when still locked.
 */
export async function normalizeExpiredLoginLock(
  userId: string,
  user: LockRow,
  now = Date.now(),
): Promise<LockRow> {
  if (user.lockedUntil && user.lockedUntil.getTime() <= now) {
    return prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: 0, lockedUntil: null },
      select: { failedLoginAttempts: true, lockedUntil: true },
    });
  }
  return user;
}

/** Records one wrong credential and locks the account on the third failure. */
export async function registerFailedLogin(
  userId: string,
  now = Date.now(),
): Promise<LoginLockState> {
  const current = await prisma.user.findUnique({
    where: { id: userId },
    select: { failedLoginAttempts: true, lockedUntil: true },
  });
  if (!current) {
    return {
      locked: false,
      retryAfterSeconds: 0,
      failedAttempts: 0,
      remainingAttempts: 0,
    };
  }

  const normalized = await normalizeExpiredLoginLock(userId, current, now);
  const existing = loginLockState(normalized, now);
  if (existing.locked) return existing;

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      failedLoginAttempts: { increment: 1 },
      ...(normalized.failedLoginAttempts + 1 >= MAX_FAILED_LOGIN_ATTEMPTS
        ? { lockedUntil: new Date(now + LOGIN_LOCK_MS) }
        : {}),
    },
    select: { failedLoginAttempts: true, lockedUntil: true },
  });

  return loginLockState(updated, now);
}

/** Clears the counter after a successful login on any surface. */
export async function clearLoginLock(userId: string): Promise<void> {
  await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [{ failedLoginAttempts: { gt: 0 } }, { lockedUntil: { not: null } }],
    },
    data: { failedLoginAttempts: 0, lockedUntil: null },
  });
}
