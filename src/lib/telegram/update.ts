import { getTelegramTransport } from "@/lib/telegram/transport";
import { consumeTelegramLinkToken } from "@/lib/telegram/link";
import { loginOwnerFromTelegram, shopsForTelegramUser } from "@/lib/telegram/bot-login";
import { limiters } from "@/lib/rate-limit";
import { normalizeUzPhone } from "@/lib/phone";
import { escapeHtml } from "@/lib/telegram/message";
import { logger } from "@/lib/logger";

type TelegramUpdate = {
  message?: {
    message_id?: number;
    text?: string;
    chat?: { id?: number | string; type?: string };
    from?: { id?: number | string };
    contact?: { phone_number?: string };
  };
};

const START_RE = /^\/start(?:@\w+)?(?:\s+(\S+))?\s*$/;
const LOGIN_RE = /^\/login(?:@\w+)?\s*$/;
const CANCEL_RE = /^\/(?:cancel|stop)(?:@\w+)?\s*$/;

const STATE_TTL_MS = 10 * 60_000;

type PendingLogin =
  { step: "phone"; at: number } | { step: "password"; phone: string; at: number };

/** Per-process conversation state; a restart simply asks the owner to /start again. */
const pendingLogins = new Map<string, PendingLogin>();

export function resetTelegramBotState(): void {
  pendingLogins.clear();
}

const REPLIES = {
  welcome:
    "Assalomu alaykum! Do'kon egasi sifatida kirish uchun telefon raqamingizni yuboring.\nMasalan: +998 90 123 45 67",
  askPassword: "Endi parolingizni yuboring. Parol xabar yuborilgach o'chiriladi.",
  invalidPhone: "Telefon raqami noto'g'ri. Qaytadan yuboring. Masalan: +998 90 123 45 67",
  invalidCredentials: "Telefon yoki parol noto'g'ri.",
  noAccess:
    "Bu akkauntda faol do'kon egasi huquqi yo'q. Boshqa akkaunt bilan /start orqali kiring.",
  conflict:
    "Bu Telegram akkaunt boshqa foydalanuvchiga ulangan. Avval o'sha kabinetdan uzilishni so'rang.",
  cancelled: "Bekor qilindi. Qaytadan boshlash uchun /start yuboring.",
  help: "Buyurtmalarni olish uchun /start yuboring va telefon raqamingiz bilan kiring.",
  linked: "✅ Telegram ulandi. Endi yangi buyurtmalar haqida shu yerga xabar keladi.",
  expired:
    "Havola eskirgan yoki noto'g'ri. Do'kon kabinetidagi «Profil» bo'limidan yangi havola oling yoki /start orqali login qiling.",
};

function asId(value: number | string | undefined): bigint | null {
  if (value === undefined) return null;
  const text = String(value);
  if (!/^\d{1,20}$/.test(text)) return null;
  return BigInt(text);
}

async function reply(chatId: bigint, text: string): Promise<void> {
  try {
    await getTelegramTransport().sendMessage(chatId, text);
  } catch {
    // Delivery is best-effort; the webhook/poller must keep running.
  }
}

async function deleteMessage(
  chatId: bigint,
  messageId: number | undefined,
): Promise<void> {
  if (!messageId) return;
  try {
    await getTelegramTransport().deleteMessage?.(chatId, messageId);
  } catch {
    // Best effort: never block the login flow on cleanup.
  }
}

function lockedText(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Juda ko'p noto'g'ri urinish. Hisob ${minutes} daqiqaga bloklandi. Keyin qayta urinib ko'ring.`;
}

function attemptsText(remaining: number): string {
  return `${REPLIES.invalidCredentials} Qolgan urinishlar: ${Math.max(0, remaining)}.`;
}

function stateFor(key: string): PendingLogin | null {
  const state = pendingLogins.get(key);
  if (!state) return null;
  if (Date.now() - state.at > STATE_TTL_MS) {
    pendingLogins.delete(key);
    return null;
  }
  return state;
}

function recordBotFailure(chatKey: string) {
  const state = limiters.telegramLoginByChat.hit(chatKey);
  if (state.remaining === 0) limiters.telegramLoginByChat.block(chatKey);
  return state;
}

async function beginLogin(chatId: bigint, chatKey: string, telegramUserId: bigint) {
  const shops = await shopsForTelegramUser(telegramUserId);
  if (shops.length > 0) {
    pendingLogins.delete(chatKey);
    await reply(
      chatId,
      `Siz allaqachon ulangansiz: <b>${shops.map(escapeHtml).join(", ")}</b>. Yangi buyurtmalar shu yerga keladi.`,
    );
    return;
  }
  pendingLogins.set(chatKey, { step: "phone", at: Date.now() });
  await reply(chatId, REPLIES.welcome);
}

/**
 * Handles one Telegram update. Shared by the production webhook and the local
 * long-polling worker so both paths behave identically.
 */
export async function handleTelegramUpdate(update: unknown): Promise<void> {
  const message = (update as TelegramUpdate | null)?.message;
  const text = message?.text?.trim() ?? "";
  const chatId = asId(message?.chat?.id);
  const telegramUserId = asId(message?.from?.id);

  if (!message || !chatId || !telegramUserId || message.chat?.type !== "private") {
    return;
  }

  const chatKey = telegramUserId.toString();

  if (CANCEL_RE.test(text)) {
    pendingLogins.delete(chatKey);
    await reply(chatId, REPLIES.cancelled);
    return;
  }

  const start = START_RE.exec(text);
  if (start || LOGIN_RE.test(text)) {
    const limit = limiters.telegramLoginByChat.check(chatKey);
    if (!limit.allowed) {
      pendingLogins.delete(chatKey);
      await reply(chatId, lockedText(limit.retryAfterSeconds));
      return;
    }

    const token = start?.[1];
    if (!token) {
      await beginLogin(chatId, chatKey, telegramUserId);
      return;
    }

    const result = await consumeTelegramLinkToken({
      token,
      telegramUserId,
      telegramChatId: chatId,
    });
    if (result.ok) {
      pendingLogins.delete(chatKey);
      limiters.telegramLoginByChat.reset(chatKey);
      await reply(chatId, REPLIES.linked);
      return;
    }

    logger.warn("telegram.link_failed", { reason: result.reason });
    const state = recordBotFailure(chatKey);
    await reply(
      chatId,
      state.remaining === 0 ? lockedText(state.retryAfterSeconds) : REPLIES.expired,
    );
    return;
  }

  const state = stateFor(chatKey);
  if (!state) {
    await reply(chatId, REPLIES.help);
    return;
  }

  const limit = limiters.telegramLoginByChat.check(chatKey);
  if (!limit.allowed) {
    pendingLogins.delete(chatKey);
    await reply(chatId, lockedText(limit.retryAfterSeconds));
    return;
  }

  if (state.step === "phone") {
    const candidate = message.contact?.phone_number ?? text;
    const phone = normalizeUzPhone(candidate);
    if (!phone) {
      const failure = recordBotFailure(chatKey);
      await reply(
        chatId,
        failure.remaining === 0
          ? lockedText(failure.retryAfterSeconds)
          : REPLIES.invalidPhone,
      );
      return;
    }
    pendingLogins.set(chatKey, { step: "password", phone, at: Date.now() });
    await reply(chatId, REPLIES.askPassword);
    return;
  }

  // Password step: the message is removed from the chat before any reply.
  await deleteMessage(chatId, message.message_id);

  const result = await loginOwnerFromTelegram({
    phoneE164: state.phone,
    password: text,
    telegramUserId,
    telegramChatId: chatId,
  });

  if (result.ok) {
    pendingLogins.delete(chatKey);
    limiters.telegramLoginByChat.reset(chatKey);
    await reply(
      chatId,
      `✅ Ulandi: <b>${result.shopNames.map(escapeHtml).join(", ")}</b>. Yangi buyurtmalar shu yerga keladi.`,
    );
    return;
  }

  if (result.reason === "locked") {
    pendingLogins.delete(chatKey);
    await reply(chatId, lockedText(result.retryAfterSeconds));
    return;
  }

  if (result.reason === "conflict") {
    pendingLogins.delete(chatKey);
    await reply(chatId, REPLIES.conflict);
    return;
  }

  if (result.reason === "no_access") {
    pendingLogins.delete(chatKey);
    await reply(chatId, REPLIES.noAccess);
    return;
  }

  const failure = recordBotFailure(chatKey);
  if (failure.remaining === 0) {
    pendingLogins.delete(chatKey);
    await reply(chatId, lockedText(failure.retryAfterSeconds));
    return;
  }

  const remaining =
    result.remainingAttempts > 0
      ? Math.min(result.remainingAttempts, failure.remaining)
      : failure.remaining;
  await reply(chatId, attemptsText(remaining));
}
