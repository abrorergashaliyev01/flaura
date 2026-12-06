"use server";

import { unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireShopOwner } from "@/lib/auth/guards";
import {
  assertCsrf,
  errorState,
  readString,
  successState,
  toErrorState,
  type ActionState,
} from "@/lib/action";
import { orderPhoneSchema, zodErrors } from "@/lib/validation";
import { updateShopOrderPhone } from "@/lib/services/shops";
import { createTelegramLinkToken } from "@/lib/telegram/link";
import type { TelegramLinkState } from "@/lib/telegram/link-state";
import { limiters } from "@/lib/rate-limit";
import { AppError } from "@/lib/errors";
import { routes } from "@/lib/routes";
import type { MessageKey } from "@/i18n/messages/uz-Latn";

function flash(path: string, key: "ok" | "error", value: string): string {
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}${key}=${encodeURIComponent(value)}`;
}

export async function updateOrderPhoneAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const access = await requireShopOwner();
    assertCsrf(formData, access.session);

    const parsed = orderPhoneSchema.safeParse({ phone: readString(formData, "phone") });
    if (!parsed.success) {
      const result = zodErrors(parsed.error);
      return errorState(
        result.error,
        Object.fromEntries(
          Object.entries(result.fieldErrors).map(([key, value]) => [
            key,
            value as MessageKey,
          ]),
        ),
      );
    }

    await updateShopOrderPhone(access.shop.id, parsed.data.phone, access.session.userId);
    revalidatePath(routes.dashboardProfile);
    revalidatePath(routes.storefront);
    return successState(
      "profile.saved",
      flash(routes.dashboardProfile, "ok", "profile.saved"),
    );
  } catch (error) {
    unstable_rethrow(error);
    return toErrorState(error);
  }
}

/**
 * Issues a one-time Telegram deep-link token. The raw token exists only in the
 * returned URL; the database stores its hash. Rate limited per user.
 */
export async function createTelegramLinkAction(
  _prev: TelegramLinkState,
  formData: FormData,
): Promise<TelegramLinkState> {
  try {
    const access = await requireShopOwner();
    assertCsrf(formData, access.session);

    const limited = limiters.telegramLinkByUser.hit(access.session.userId);
    if (!limited.allowed) {
      return { status: "error", error: "errors.rateLimited" };
    }

    const { deepLink, expiresAt } = await createTelegramLinkToken(access.session.userId);
    return { status: "success", deepLink, expiresAt: expiresAt.toISOString() };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof AppError) {
      return { status: "error", error: error.code as MessageKey };
    }
    return { status: "error", error: "profile.telegramTokenError" };
  }
}
