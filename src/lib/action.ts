import { AppError } from "@/lib/errors";
import { csrfMatches, type SessionRecord } from "@/lib/auth/session";
import { errorSummary, logger } from "@/lib/logger";
import type { MessageKey } from "@/i18n/messages/uz-Latn";
import type { ActionState } from "@/lib/action-types";

export type { ActionState } from "@/lib/action-types";
export { idleState } from "@/lib/action-types";

export function errorState(
  error: MessageKey,
  fieldErrors?: Record<string, MessageKey>,
): ActionState {
  return { status: "error", error, fieldErrors };
}

export function successState(message?: MessageKey, redirectTo?: string): ActionState {
  return {
    status: "success",
    ...(message ? { message } : {}),
    ...(redirectTo ? { redirectTo } : {}),
  };
}

/** Map thrown errors to a safe, translated form state. */
export function toErrorState(
  error: unknown,
  fallback: MessageKey = "errors.generic",
): ActionState {
  if (error instanceof AppError) {
    return {
      status: "error",
      error: error.code as MessageKey,
      ...(error.field
        ? { fieldErrors: { [error.field]: error.code as MessageKey } }
        : {}),
    };
  }
  logger.error("action.unhandled_error", errorSummary(error));
  return errorState(fallback);
}

/**
 * Every authenticated mutation must carry the session's CSRF token. The token
 * is rendered into forms by the server and compared in constant time.
 */
export function assertCsrf(
  formData: FormData,
  session: Pick<SessionRecord, "csrfToken">,
): void {
  const submitted = formData.get("csrf");
  if (!csrfMatches(session, submitted)) throw new AppError("errors.csrf");
}

export function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function readStrings(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .filter((value): value is string => typeof value === "string" && value.length > 0);
}
