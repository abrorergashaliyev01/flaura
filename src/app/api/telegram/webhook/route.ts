import { getConfig } from "@/lib/config";
import { hasJsonContentType, safeEqual } from "@/lib/security";
import { handleTelegramUpdate } from "@/lib/telegram/update";

export const dynamic = "force-dynamic";

/**
 * Telegram webhook. Authenticated with the secret token configured when the
 * webhook is registered. Link tokens and bot logins are handled by the shared
 * update handler, which never logs credentials.
 */
export async function POST(request: Request) {
  const config = getConfig();
  if (!config.TELEGRAM_WEBHOOK_SECRET) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }

  const secret = request.headers.get("x-telegram-bot-api-secret-token");
  if (!secret || !safeEqual(config.TELEGRAM_WEBHOOK_SECRET, secret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!hasJsonContentType(request)) {
    return Response.json({ error: "unsupported_media_type" }, { status: 415 });
  }

  let update: unknown;
  try {
    update = await request.json();
  } catch {
    return Response.json({ ok: true });
  }

  await handleTelegramUpdate(update);
  return Response.json({ ok: true });
}
