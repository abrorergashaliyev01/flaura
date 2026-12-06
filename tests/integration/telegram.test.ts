import { beforeEach, describe, expect, it } from "vitest";
import { db, createShopWithOwner, createUser, resetDatabase } from "../helpers/db";
import {
  consumeTelegramLinkToken,
  createTelegramLinkToken,
  getTelegramStatus,
} from "@/lib/telegram/link";
import { handleTelegramUpdate, resetTelegramBotState } from "@/lib/telegram/update";
import { limiters } from "@/lib/rate-limit";

beforeEach(async () => {
  await resetDatabase();
  resetTelegramBotState();
});

describe("Telegram account linking", () => {
  it("creates a one-time token and links exactly one account", async () => {
    const { owner } = await createShopWithOwner();
    const { deepLink, expiresAt } = await createTelegramLinkToken(owner.id);

    expect(deepLink).toMatch(/^https:\/\/t\.me\/gul_test_bot\?start=[A-Za-z0-9_-]{20,}$/);
    const token = new URL(deepLink).searchParams.get("start")!;
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());

    const rows = await db.telegramLinkToken.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toContain(token);
    expect(rows[0].tokenHash).toMatch(/^[a-f0-9]{64}$/);

    const result = await consumeTelegramLinkToken({
      token,
      telegramUserId: 777_000_111n,
      telegramChatId: 777_000_111n,
    });
    expect(result).toEqual({ ok: true });

    const status = await getTelegramStatus(owner.id);
    expect(status.connected).toBe(true);
    expect(status.telegramUserId).toBe(777_000_111n);

    const replay = await consumeTelegramLinkToken({
      token,
      telegramUserId: 888_000_222n,
      telegramChatId: 888_000_222n,
    });
    expect(replay).toEqual({ ok: false, reason: "expired" });
  });

  it("rejects expired and malformed tokens", async () => {
    const { owner } = await createShopWithOwner();
    const { deepLink } = await createTelegramLinkToken(owner.id);
    const token = new URL(deepLink).searchParams.get("start")!;

    await db.telegramLinkToken.updateMany({
      data: { expiresAt: new Date(Date.now() - 1) },
    });
    expect(
      await consumeTelegramLinkToken({
        token,
        telegramUserId: 1n,
        telegramChatId: 1n,
      }),
    ).toEqual({ ok: false, reason: "expired" });

    expect(
      await consumeTelegramLinkToken({
        token: "short",
        telegramUserId: 1n,
        telegramChatId: 1n,
      }),
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("rejects a Telegram account already linked to another user", async () => {
    const { owner: first } = await createShopWithOwner();
    const second = await createUser({ fullName: "Second" });

    const firstToken = await createTelegramLinkToken(first.id);
    await consumeTelegramLinkToken({
      token: new URL(firstToken.deepLink).searchParams.get("start")!,
      telegramUserId: 555n,
      telegramChatId: 555n,
    });

    const secondToken = await createTelegramLinkToken(second.id);
    const result = await consumeTelegramLinkToken({
      token: new URL(secondToken.deepLink).searchParams.get("start")!,
      telegramUserId: 555n,
      telegramChatId: 555n,
    });
    expect(result).toEqual({ ok: false, reason: "conflict" });
    expect((await getTelegramStatus(second.id)).connected).toBe(false);
  });

  it("invalidates the previous token when a new one is generated", async () => {
    const { owner } = await createShopWithOwner();
    const first = await createTelegramLinkToken(owner.id);
    const second = await createTelegramLinkToken(owner.id);
    expect(second.deepLink).not.toBe(first.deepLink);

    const oldResult = await consumeTelegramLinkToken({
      token: new URL(first.deepLink).searchParams.get("start")!,
      telegramUserId: 12n,
      telegramChatId: 12n,
    });
    expect(oldResult.ok).toBe(false);

    const newResult = await consumeTelegramLinkToken({
      token: new URL(second.deepLink).searchParams.get("start")!,
      telegramUserId: 12n,
      telegramChatId: 12n,
    });
    expect(newResult.ok).toBe(true);
  });
});

describe("Telegram bot login", () => {
  let chatCounter = 9_000_000_000n;

  function update(chatId: bigint, text: string) {
    return {
      update_id: Number(chatId),
      message: {
        message_id: 1,
        text,
        chat: { id: chatId.toString(), type: "private" },
        from: { id: chatId.toString() },
      },
    };
  }

  it("links the owner after /start, phone and password", async () => {
    const { owner } = await createShopWithOwner();
    const ownerRow = await db.user.findUniqueOrThrow({ where: { id: owner.id } });
    const chatId = (chatCounter += 1n);
    limiters.telegramLoginByChat.reset(chatId.toString());

    await handleTelegramUpdate(update(chatId, "/start"));
    await handleTelegramUpdate(update(chatId, ownerRow.phoneE164));
    await handleTelegramUpdate(update(chatId, "TestPassword123!"));

    const status = await getTelegramStatus(owner.id);
    expect(status.connected).toBe(true);
    expect(status.telegramUserId).toBe(chatId);
  });

  it("locks the account after three wrong passwords", async () => {
    const { owner } = await createShopWithOwner();
    const ownerRow = await db.user.findUniqueOrThrow({ where: { id: owner.id } });
    const chatId = (chatCounter += 1n);
    limiters.telegramLoginByChat.reset(chatId.toString());

    await handleTelegramUpdate(update(chatId, "/start"));
    await handleTelegramUpdate(update(chatId, ownerRow.phoneE164));
    await handleTelegramUpdate(update(chatId, "WrongPassword1!"));
    await handleTelegramUpdate(update(chatId, "WrongPassword2!"));
    await handleTelegramUpdate(update(chatId, "WrongPassword3!"));

    const row = await db.user.findUniqueOrThrow({ where: { id: owner.id } });
    expect(row.failedLoginAttempts).toBe(3);
    expect(row.lockedUntil?.getTime()).toBeGreaterThan(Date.now());
    expect((await getTelegramStatus(owner.id)).connected).toBe(false);
  });

  it("rejects a locked account even with the correct password", async () => {
    const { owner } = await createShopWithOwner();
    const ownerRow = await db.user.findUniqueOrThrow({ where: { id: owner.id } });
    const chatId = (chatCounter += 1n);
    limiters.telegramLoginByChat.reset(chatId.toString());

    await db.user.update({
      where: { id: owner.id },
      data: {
        failedLoginAttempts: 3,
        lockedUntil: new Date(Date.now() + 60 * 60_000),
      },
    });

    await handleTelegramUpdate(update(chatId, "/start"));
    await handleTelegramUpdate(update(chatId, ownerRow.phoneE164));
    await handleTelegramUpdate(update(chatId, "TestPassword123!"));

    expect((await getTelegramStatus(owner.id)).connected).toBe(false);
  });
});
