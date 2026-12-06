import type { MessageKey } from "@/i18n/messages/uz-Latn";

/** Serializable state returned by the Telegram link server action. */
export type TelegramLinkState = {
  status: "idle" | "error" | "success";
  error?: MessageKey;
  deepLink?: string;
  expiresAt?: string;
};

export const initialTelegramLinkState: TelegramLinkState = { status: "idle" };
