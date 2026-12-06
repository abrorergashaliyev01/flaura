import { beforeEach, describe, expect, it } from "vitest";
import { createUser, db, resetDatabase } from "../helpers/db";
import {
  clearLoginLock,
  LOGIN_LOCK_MS,
  loginLockState,
  normalizeExpiredLoginLock,
  registerFailedLogin,
} from "@/lib/auth/login-lock";

beforeEach(async () => {
  await resetDatabase();
});

describe("account login lockout", () => {
  it("locks the account on the third consecutive wrong credential", async () => {
    const user = await createUser();
    const now = Date.now();

    const first = await registerFailedLogin(user.id, now);
    expect(first.locked).toBe(false);
    expect(first.remainingAttempts).toBe(2);

    const second = await registerFailedLogin(user.id, now);
    expect(second.locked).toBe(false);
    expect(second.remainingAttempts).toBe(1);

    const third = await registerFailedLogin(user.id, now);
    expect(third.locked).toBe(true);
    expect(third.remainingAttempts).toBe(0);
    expect(third.retryAfterSeconds).toBe(Math.ceil(LOGIN_LOCK_MS / 1000));

    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.failedLoginAttempts).toBe(3);
    expect(row.lockedUntil?.getTime()).toBe(now + LOGIN_LOCK_MS);
    expect(loginLockState(row, now).locked).toBe(true);
  });

  it("clears the counter after a successful login", async () => {
    const user = await createUser();
    await registerFailedLogin(user.id);
    await registerFailedLogin(user.id);

    await clearLoginLock(user.id);

    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.failedLoginAttempts).toBe(0);
    expect(row.lockedUntil).toBeNull();
    expect(loginLockState(row).locked).toBe(false);
  });

  it("starts a fresh window once the one-hour lock expires", async () => {
    const user = await createUser();
    const now = Date.now();
    await registerFailedLogin(user.id, now);
    await registerFailedLogin(user.id, now);
    await registerFailedLogin(user.id, now);

    const expired = new Date(now + LOGIN_LOCK_MS + 1);
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    const normalized = await normalizeExpiredLoginLock(user.id, row, expired.getTime());

    expect(normalized.failedLoginAttempts).toBe(0);
    expect(normalized.lockedUntil).toBeNull();
    expect(loginLockState(normalized, expired.getTime()).locked).toBe(false);
  });
});
