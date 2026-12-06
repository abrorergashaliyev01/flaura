import { prisma } from "@/lib/db";
import { getConfig, shopOrigin } from "@/lib/config";
import { logger } from "@/lib/logger";
import { routes } from "@/lib/routes";
import type { TelegramTransport } from "@/lib/telegram/transport";
import { buildOrderMessage } from "@/lib/telegram/message";
import type { Locale } from "@/i18n/locale";

const STALE_PROCESSING_MS = 5 * 60_000;

export type OutboxRunResult = {
  claimed: number;
  sent: number;
  retried: number;
  failed: number;
};

function localeFor(preferred: string): Locale {
  return preferred === "UZ_CYRL" ? "uz-Cyrl" : "uz-Latn";
}

function backoffMs(attemptCount: number, retryAfterSeconds?: number): number {
  if (retryAfterSeconds) return Math.min(retryAfterSeconds * 1000, 3_600_000);
  return Math.min(30_000 * 2 ** Math.max(0, attemptCount - 1), 3_600_000);
}

/**
 * Processes one due batch of the notification outbox.
 * Delivery state is marked before sending; a crash after Telegram accepted the
 * message but before the SENT update can produce a duplicate (Telegram has no
 * idempotency key). This window is documented in ARCHITECTURE.md.
 */
export async function processOutboxOnce(
  transport: TelegramTransport,
  options?: { batchSize?: number; maxAttempts?: number; now?: number },
): Promise<OutboxRunResult> {
  const config = getConfig();
  const now = options?.now ?? Date.now();
  const batchSize = options?.batchSize ?? config.WORKER_BATCH_SIZE;
  const maxAttempts = options?.maxAttempts ?? config.OUTBOX_MAX_ATTEMPTS;
  const result: OutboxRunResult = { claimed: 0, sent: 0, retried: 0, failed: 0 };

  await prisma.notificationOutbox.updateMany({
    where: {
      status: "PROCESSING",
      updatedAt: { lt: new Date(now - STALE_PROCESSING_MS) },
    },
    data: { status: "PENDING" },
  });

  const candidates = await prisma.notificationOutbox.findMany({
    where: {
      status: "PENDING",
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date(now) } }],
    },
    orderBy: { createdAt: "asc" },
    take: batchSize,
    select: { id: true },
  });
  if (candidates.length === 0) return result;

  const ids: string[] = [];
  for (const candidate of candidates) {
    const claimed = await prisma.notificationOutbox.updateMany({
      where: { id: candidate.id, status: "PENDING" },
      data: { status: "PROCESSING" },
    });
    if (claimed.count === 1) ids.push(candidate.id);
  }
  result.claimed = ids.length;
  if (ids.length === 0) return result;

  const rows = await prisma.notificationOutbox.findMany({
    where: { id: { in: ids }, status: "PROCESSING" },
    include: {
      order: {
        include: {
          items: { orderBy: { sortOrder: "asc" } },
          shop: { select: { name: true, slug: true } },
        },
      },
      user: { select: { preferredLocale: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  for (const row of rows) {
    const shopBase = shopOrigin(row.order.shop.slug);
    const text = buildOrderMessage(
      row.order.shop.name,
      {
        orderNumber: row.order.orderNumber,
        customerName: row.order.customerName,
        customerPhone: row.order.customerPhone,
        totalUzs: row.order.totalUzs,
        createdAt: row.order.createdAt,
        items: row.order.items.map((item) => ({
          ...item,
          url: `${shopBase}${routes.dashboardOrderItem(row.orderId, item.id)}`,
        })),
      },
      localeFor(row.user.preferredLocale),
    );

    const send = await transport.sendMessage(row.telegramChatId, text);

    if (send.ok) {
      await prisma.notificationOutbox.updateMany({
        where: { id: row.id, status: "PROCESSING" },
        data: { status: "SENT", sentAt: new Date(), lastErrorCode: null },
      });
      result.sent += 1;
      continue;
    }

    const attemptCount = row.attemptCount + 1;
    const failed = attemptCount >= maxAttempts;
    await prisma.notificationOutbox.updateMany({
      where: { id: row.id, status: "PROCESSING" },
      data: {
        status: failed ? "FAILED" : "PENDING",
        attemptCount,
        nextAttemptAt: failed
          ? null
          : new Date(now + backoffMs(attemptCount, send.retryAfterSeconds)),
        lastErrorCode: send.code.slice(0, 64),
      },
    });
    if (failed) {
      result.failed += 1;
      logger.error("outbox.notification_failed", {
        outboxId: row.id,
        orderId: row.orderId,
        attempts: attemptCount,
        errorCode: send.code,
      });
    } else {
      result.retried += 1;
    }
  }

  return result;
}
