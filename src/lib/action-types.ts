import type { MessageKey } from "@/i18n/messages/uz-Latn";

/**
 * Client-safe action state contract. This module must stay free of server
 * imports (`next/headers`, database, etc.) because client components use it
 * for `useActionState` initial values and typing.
 */
export type ActionState = {
  status: "idle" | "success" | "error";
  error?: MessageKey;
  message?: MessageKey;
  fieldErrors?: Record<string, MessageKey>;
  /** Trusted, server-generated path for a full-page navigation. */
  redirectTo?: string;
};

export const idleState: ActionState = { status: "idle" };
