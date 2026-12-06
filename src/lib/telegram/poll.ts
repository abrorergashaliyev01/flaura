import { getConfig } from "@/lib/config";
import { logger } from "@/lib/logger";
import { handleTelegramUpdate } from "@/lib/telegram/update";

type TelegramApiResponse<T> = {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
  /** Low-level network detail (for example ETIMEDOUT), never credentials. */
  cause?: string;
};

/** Extracts a short reason from a fetch failure without leaking the URL/token. */
function networkCause(error: unknown): string | undefined {
  if (!(error instanceof Error)) return undefined;
  const cause = (error as { cause?: { code?: string; message?: string } }).cause;
  return cause?.code ?? cause?.message ?? error.message;
}

async function callTelegram<T>(
  method: string,
  payload: Record<string, unknown>,
  signal: AbortSignal,
): Promise<TelegramApiResponse<T>> {
  const config = getConfig();
  if (!config.TELEGRAM_BOT_TOKEN) {
    return { ok: false, description: "TELEGRAM_BOT_TOKEN is not set" };
  }

  try {
    const response = await fetch(
      `${config.TELEGRAM_API_BASE_URL}/bot${config.TELEGRAM_BOT_TOKEN}/${method}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal,
      },
    );
    const body = (await response
      .json()
      .catch(() => null)) as TelegramApiResponse<T> | null;
    if (!body) return { ok: false, description: `telegram_${response.status}` };
    return body;
  } catch (error) {
    return {
      ok: false,
      description: error instanceof Error ? error.name : "telegram_network",
      cause: networkCause(error),
    };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Local/development bot transport: long-polls Telegram instead of receiving a
 * webhook, so the bot works without a public HTTPS endpoint. Production uses
 * `/api/telegram/webhook`; running both at once is not supported by Telegram.
 */
export async function runTelegramPoller(): Promise<void> {
  const config = getConfig();
  if (!config.TELEGRAM_BOT_TOKEN) {
    throw new Error("TELEGRAM_BOT_TOKEN is not set; cannot start the bot poller");
  }

  const removed = await callTelegram<boolean>(
    "deleteWebhook",
    { drop_pending_updates: false },
    AbortSignal.timeout(15_000),
  );
  if (!removed.ok) {
    logger.warn("telegram.delete_webhook_failed", { reason: removed.description });
  }

  let offset = 0;
  let stopping = false;

  const stop = (signal: string) => {
    if (stopping) return;
    stopping = true;
    logger.info("telegram.poller_stopping", { signal });
  };
  process.on("SIGTERM", () => stop("SIGTERM"));
  process.on("SIGINT", () => stop("SIGINT"));

  logger.info("telegram.poller_started", { username: config.TELEGRAM_BOT_USERNAME });

  while (!stopping) {
    const startedAt = Date.now();
    const response = await callTelegram<Array<{ update_id: number }>>(
      "getUpdates",
      { offset, timeout: 25, allowed_updates: ["message"] },
      AbortSignal.timeout(35_000),
    );

    if (!response.ok) {
      if (!stopping) {
        logger.warn("telegram.get_updates_failed", {
          reason: response.description,
          code: response.error_code,
          cause: response.cause,
          elapsedMs: Date.now() - startedAt,
        });
        await sleep(5_000);
      }
      continue;
    }

    for (const update of response.result ?? []) {
      offset = update.update_id + 1;
      try {
        await handleTelegramUpdate(update);
      } catch {
        logger.error("telegram.update_failed", { updateId: update.update_id });
      }
    }
  }
}
