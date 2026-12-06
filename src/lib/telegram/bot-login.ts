import { prisma } from "@/lib/db";
import { AUDIT, audit } from "@/lib/audit";
import { burnPasswordTime, verifyPassword } from "@/lib/auth/password";
import {
  clearLoginLock,
  loginLockState,
  normalizeExpiredLoginLock,
  registerFailedLogin,
} from "@/lib/auth/login-lock";

export type BotLoginResult =
  | { ok: true; shopNames: string[] }
  | { ok: false; reason: "locked"; retryAfterSeconds: number }
  | { ok: false; reason: "invalid"; remainingAttempts: number }
  | { ok: false; reason: "conflict" }
  | { ok: false; reason: "no_access" };

/**
 * Password login for the shared Telegram bot. Uses the same account lockout as
 * the website: three consecutive wrong credentials lock the account for one
 * hour. The password is verified in memory and never persisted.
 */
export async function loginOwnerFromTelegram(input: {
  phoneE164: string;
  password: string;
  telegramUserId: bigint;
  telegramChatId: bigint;
}): Promise<BotLoginResult> {
  const user = await prisma.user.findUnique({
    where: { phoneE164: input.phoneE164 },
    select: {
      id: true,
      passwordHash: true,
      isActive: true,
      failedLoginAttempts: true,
      lockedUntil: true,
      memberships: {
        where: {
          role: "SHOP_OWNER",
          isActive: true,
          shop: { status: "ACTIVE" },
        },
        select: { shop: { select: { name: true } } },
      },
    },
  });

  if (!user) {
    await burnPasswordTime(input.password);
    return { ok: false, reason: "invalid", remainingAttempts: 0 };
  }

  const normalized = await normalizeExpiredLoginLock(user.id, user);
  const lock = loginLockState(normalized);
  if (lock.locked) {
    return { ok: false, reason: "locked", retryAfterSeconds: lock.retryAfterSeconds };
  }

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) {
    const state = await registerFailedLogin(user.id);
    if (state.locked) {
      return { ok: false, reason: "locked", retryAfterSeconds: state.retryAfterSeconds };
    }
    return { ok: false, reason: "invalid", remainingAttempts: state.remainingAttempts };
  }

  if (!user.isActive || user.memberships.length === 0) {
    return { ok: false, reason: "no_access" };
  }

  // Correct credentials: any previous lock is spent, even if linking conflicts.
  await clearLoginLock(user.id);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.telegramConnection.upsert({
        where: { userId: user.id },
        update: {
          telegramUserId: input.telegramUserId,
          telegramChatId: input.telegramChatId,
          linkedAt: new Date(),
        },
        create: {
          userId: user.id,
          telegramUserId: input.telegramUserId,
          telegramChatId: input.telegramChatId,
        },
      });

      await audit(tx, {
        action: AUDIT.TELEGRAM_LINK,
        entityType: "user",
        entityId: user.id,
        actorUserId: user.id,
        metadata: { source: "telegram_bot_login" },
      });
    });
  } catch {
    // Unique violation: this Telegram account is already linked to another user.
    return { ok: false, reason: "conflict" };
  }

  return { ok: true, shopNames: user.memberships.map((member) => member.shop.name) };
}

/** Shop names already receiving orders for this Telegram account. */
export async function shopsForTelegramUser(telegramUserId: bigint): Promise<string[]> {
  const connection = await prisma.telegramConnection.findUnique({
    where: { telegramUserId },
    select: {
      user: {
        select: {
          memberships: {
            where: { role: "SHOP_OWNER", isActive: true, shop: { status: "ACTIVE" } },
            select: { shop: { select: { name: true } } },
          },
        },
      },
    },
  });
  return connection?.user.memberships.map((member) => member.shop.name) ?? [];
}
