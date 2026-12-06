import { prisma } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { AppError } from "@/lib/errors";
import { randomToken, sha256Hex } from "@/lib/crypto";
import { AUDIT, audit } from "@/lib/audit";

const TOKEN_TTL_MS = 10 * 60_000;

/**
 * Creates a one-time Telegram deep-link token. Only the SHA-256 hash is stored;
 * the raw token is returned once and never logged.
 */
export async function createTelegramLinkToken(
  userId: string,
): Promise<{ deepLink: string; expiresAt: Date }> {
  const config = getConfig();
  if (!config.TELEGRAM_BOT_USERNAME) {
    throw new AppError("profile.telegramTokenError");
  }

  const token = randomToken(24);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

  await prisma.$transaction(async (tx) => {
    // Only one active link token per user.
    await tx.telegramLinkToken.deleteMany({ where: { userId, usedAt: null } });
    await tx.telegramLinkToken.create({
      data: { userId, tokenHash: sha256Hex(token), expiresAt },
    });
  });

  return {
    deepLink: `https://t.me/${config.TELEGRAM_BOT_USERNAME}?start=${token}`,
    expiresAt,
  };
}

export type LinkResult =
  { ok: true } | { ok: false; reason: "expired" | "conflict" | "invalid" };

/** Validates and consumes a one-time token, linking Telegram to the user. */
export async function consumeTelegramLinkToken(input: {
  token: string;
  telegramUserId: bigint;
  telegramChatId: bigint;
}): Promise<LinkResult> {
  if (!/^[A-Za-z0-9_-]{20,120}$/.test(input.token))
    return { ok: false, reason: "invalid" };
  const tokenHash = sha256Hex(input.token);

  try {
    return await prisma.$transaction(async (tx) => {
      const record = await tx.telegramLinkToken.findUnique({ where: { tokenHash } });
      if (!record) return { ok: false, reason: "expired" } as const;
      if (record.usedAt) return { ok: false, reason: "expired" } as const;
      if (record.expiresAt.getTime() <= Date.now()) {
        return { ok: false, reason: "expired" } as const;
      }

      const consumed = await tx.telegramLinkToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1) return { ok: false, reason: "expired" } as const;

      await tx.telegramConnection.upsert({
        where: { userId: record.userId },
        update: {
          telegramUserId: input.telegramUserId,
          telegramChatId: input.telegramChatId,
          linkedAt: new Date(),
        },
        create: {
          userId: record.userId,
          telegramUserId: input.telegramUserId,
          telegramChatId: input.telegramChatId,
        },
      });

      await audit(tx, {
        action: AUDIT.TELEGRAM_LINK,
        entityType: "user",
        entityId: record.userId,
        actorUserId: record.userId,
        metadata: { source: "telegram_webhook" },
      });

      return { ok: true } as const;
    });
  } catch {
    // Unique violation: this Telegram account is linked to another user.
    return { ok: false, reason: "conflict" };
  }
}

export async function getTelegramStatus(userId: string): Promise<{
  connected: boolean;
  telegramUserId: bigint | null;
  linkedAt: Date | null;
}> {
  const connection = await prisma.telegramConnection.findUnique({
    where: { userId },
    select: { telegramUserId: true, linkedAt: true },
  });
  return {
    connected: Boolean(connection),
    telegramUserId: connection?.telegramUserId ?? null,
    linkedAt: connection?.linkedAt ?? null,
  };
}
