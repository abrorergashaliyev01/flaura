import { beforeEach, describe, expect, it } from "vitest";
import {
  db,
  createProduct,
  createShopWithOwner,
  createUser,
  resetDatabase,
} from "../helpers/db";
import { createOrder } from "@/lib/services/orders";
import { processOutboxOnce } from "@/lib/worker/outbox";
import type { TelegramTransport } from "@/lib/telegram/transport";

beforeEach(async () => {
  await resetDatabase();
});

async function linkedOwner(shopId: string, chatId: bigint, isActive = true) {
  const user = await createUser({ fullName: "Telegram Egasi" });
  await db.shopMember.create({
    data: { shopId, userId: user.id, role: "SHOP_OWNER", isActive },
  });
  await db.telegramConnection.create({
    data: { userId: user.id, telegramUserId: chatId, telegramChatId: chatId },
  });
  return user;
}

async function orderFor(shopId: string, key = "outbox-key-12345") {
  const product = await createProduct(shopId);
  return createOrder({
    shopId,
    customerName: "Ali Valiyev",
    customerPhone: "+998901112233",
    items: [{ productId: product.id, quantity: 2 }],
    idempotencyKey: key,
  });
}

describe("notification outbox", () => {
  it("enqueues one notification per linked, active owner", async () => {
    const { shop } = await createShopWithOwner();
    const linked = await linkedOwner(shop.id, 1001n);
    const inactive = await linkedOwner(shop.id, 1002n, false);
    const unlinked = await createUser({ fullName: "Aloqasiz" });
    await db.shopMember.create({
      data: { shopId: shop.id, userId: unlinked.id, role: "SHOP_OWNER", isActive: true },
    });

    const order = await orderFor(shop.id);
    const rows = await db.notificationOutbox.findMany({ where: { orderId: order.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(linked.id);
    expect(rows[0].status).toBe("PENDING");
    expect(rows[0].telegramChatId).toBe(1001n);
    expect(rows.some((row) => row.userId === inactive.id)).toBe(false);
  });

  it("marks messages sent through the transport", async () => {
    const { shop } = await createShopWithOwner();
    await linkedOwner(shop.id, 2001n);
    const order = await orderFor(shop.id);

    const sent: { chatId: bigint; text: string }[] = [];
    const transport: TelegramTransport = {
      async sendMessage(chatId, text) {
        sent.push({ chatId, text });
        return { ok: true };
      },
    };
    const result = await processOutboxOnce(transport, { batchSize: 10 });
    expect(result).toMatchObject({ claimed: 1, sent: 1, retried: 0, failed: 0 });
    expect(sent[0].chatId).toBe(2001n);
    expect(sent[0].text).toContain(`#${order.orderNumber}`);
    expect(sent[0].text).toContain(shop.name);
    expect(sent[0].text).toContain(
      `http://${shop.slug}.localhost:3000/dashboard/orders/${order.id}/items/${order.items[0].id}`,
    );
    expect(sent[0].text).toContain("Gulni ko'rish");

    const row = await db.notificationOutbox.findFirstOrThrow({
      where: { orderId: order.id },
    });
    expect(row.status).toBe("SENT");
    expect(row.sentAt).not.toBeNull();
  });

  it("retries with backoff and eventually dead-letters", async () => {
    const { shop } = await createShopWithOwner();
    await linkedOwner(shop.id, 3001n);
    await orderFor(shop.id);

    const failing: TelegramTransport = {
      async sendMessage() {
        return { ok: false, code: "telegram_500" };
      },
    };

    const start = Date.now();
    const first = await processOutboxOnce(failing, { maxAttempts: 2, now: start });
    expect(first).toMatchObject({ sent: 0, retried: 1, failed: 0 });
    let row = await db.notificationOutbox.findFirstOrThrow();
    expect(row.status).toBe("PENDING");
    expect(row.attemptCount).toBe(1);
    expect(row.nextAttemptAt!.getTime()).toBeGreaterThan(start);

    // Not due yet.
    const tooEarly = await processOutboxOnce(failing, {
      maxAttempts: 2,
      now: start + 1_000,
    });
    expect(tooEarly.claimed).toBe(0);

    const second = await processOutboxOnce(failing, {
      maxAttempts: 2,
      now: start + 120_000,
    });
    expect(second).toMatchObject({ sent: 0, retried: 0, failed: 1 });
    row = await db.notificationOutbox.findFirstOrThrow();
    expect(row.status).toBe("FAILED");
    expect(row.attemptCount).toBe(2);
    expect(row.lastErrorCode).toBe("telegram_500");
  });

  it("honors Telegram retry_after hints", async () => {
    const { shop } = await createShopWithOwner();
    await linkedOwner(shop.id, 4001n);
    await orderFor(shop.id);

    const transport: TelegramTransport = {
      async sendMessage() {
        return { ok: false, code: "telegram_429", retryAfterSeconds: 90 };
      },
    };
    const start = Date.now();
    await processOutboxOnce(transport, { now: start });
    const row = await db.notificationOutbox.findFirstOrThrow();
    expect(row.nextAttemptAt!.getTime()).toBe(start + 90_000);
  });
});
