import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { getConfig } from "@/lib/config";

export type TelegramSendResult =
  { ok: true } | { ok: false; code: string; retryAfterSeconds?: number };

export interface TelegramTransport {
  sendMessage(chatId: bigint, text: string): Promise<TelegramSendResult>;
  /** Best-effort cleanup for messages that must not stay in the chat. */
  deleteMessage?(chatId: bigint, messageId: number): Promise<void>;
}

function classify(status: number, body: unknown): TelegramSendResult {
  if (status === 429) {
    const retry =
      body && typeof body === "object"
        ? (body as { parameters?: { retry_after?: number } }).parameters?.retry_after
        : undefined;
    return {
      ok: false,
      code: "telegram_429",
      retryAfterSeconds: typeof retry === "number" ? Math.min(retry, 3600) : 60,
    };
  }
  return { ok: false, code: `telegram_${status}` };
}

class HttpTelegramTransport implements TelegramTransport {
  async deleteMessage(chatId: bigint, messageId: number): Promise<void> {
    const config = getConfig();
    if (!config.TELEGRAM_BOT_TOKEN) return;
    try {
      await fetch(
        `${config.TELEGRAM_API_BASE_URL}/bot${config.TELEGRAM_BOT_TOKEN}/deleteMessage`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: chatId.toString(), message_id: messageId }),
          signal: AbortSignal.timeout(10_000),
        },
      );
    } catch {
      // Best effort: the login flow must not fail because cleanup did.
    }
  }

  async sendMessage(chatId: bigint, text: string): Promise<TelegramSendResult> {
    const config = getConfig();
    if (!config.TELEGRAM_BOT_TOKEN) {
      return { ok: false, code: "telegram_not_configured" };
    }

    try {
      const response = await fetch(
        `${config.TELEGRAM_API_BASE_URL}/bot${config.TELEGRAM_BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId.toString(),
            text,
            parse_mode: "HTML",
            disable_web_page_preview: true,
          }),
          signal: AbortSignal.timeout(10_000),
        },
      );

      let body: unknown = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }

      if (response.ok) {
        const ok =
          body && typeof body === "object"
            ? (body as { ok?: boolean }).ok !== false
            : true;
        return ok ? { ok: true } : { ok: false, code: "telegram_rejected" };
      }
      return classify(response.status, body);
    } catch {
      return { ok: false, code: "telegram_network" };
    }
  }
}

class FakeTelegramTransport implements TelegramTransport {
  async sendMessage(chatId: bigint, text: string): Promise<TelegramSendResult> {
    const target = path.resolve(process.cwd(), "var", "telegram-fake.jsonl");
    await mkdir(path.dirname(target), { recursive: true });
    await appendFile(
      target,
      JSON.stringify({ at: new Date().toISOString(), chatId: chatId.toString(), text }) +
        "\n",
      "utf8",
    );
    return { ok: true };
  }
}

class DisabledTelegramTransport implements TelegramTransport {
  async sendMessage(): Promise<TelegramSendResult> {
    return { ok: false, code: "telegram_disabled" };
  }
}

export function getTelegramTransport(): TelegramTransport {
  const mode = getConfig().TELEGRAM_TRANSPORT;
  if (mode === "telegram") return new HttpTelegramTransport();
  if (mode === "fake") return new FakeTelegramTransport();
  return new DisabledTelegramTransport();
}
