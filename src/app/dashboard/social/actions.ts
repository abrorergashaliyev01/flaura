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
import { socialSchema, zodErrors } from "@/lib/validation";
import { removeSocialLink, saveSocialLink } from "@/lib/services/social";
import { routes } from "@/lib/routes";
import { AppError } from "@/lib/errors";
import type { MessageKey } from "@/i18n/messages/uz-Latn";

function flash(path: string, key: "ok" | "error", value: string): string {
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}${key}=${encodeURIComponent(value)}`;
}

export async function saveSocialLinkAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const access = await requireShopOwner();
    assertCsrf(formData, access.session);

    const parsed = socialSchema.safeParse({
      platform: readString(formData, "platform"),
      url: readString(formData, "url"),
    });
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

    await saveSocialLink(
      access.shop.id,
      parsed.data.platform,
      parsed.data.url,
      access.session.userId,
    );
    revalidatePath(routes.dashboardSocial);
    revalidatePath(routes.storefront);
    return successState(
      "social.saved",
      flash(routes.dashboardSocial, "ok", "social.saved"),
    );
  } catch (error) {
    unstable_rethrow(error);
    return toErrorState(error);
  }
}

export async function removeSocialLinkAction(formData: FormData): Promise<ActionState> {
  const platform = readString(formData, "platform");
  let errorKey: MessageKey | null = null;

  try {
    const access = await requireShopOwner();
    assertCsrf(formData, access.session);
    if (platform !== "INSTAGRAM" && platform !== "TELEGRAM") {
      throw new AppError("errors.notFoundTitle");
    }

    await removeSocialLink(access.shop.id, platform, access.session.userId);
    revalidatePath(routes.dashboardSocial);
    revalidatePath(routes.storefront);
  } catch (error) {
    unstable_rethrow(error);
    errorKey = error instanceof AppError ? (error.code as MessageKey) : "errors.generic";
  }

  return successState(
    errorKey ?? "social.removed",
    flash(
      routes.dashboardSocial,
      errorKey ? "error" : "ok",
      errorKey ?? "social.removed",
    ),
  );
}
