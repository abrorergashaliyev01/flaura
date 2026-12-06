"use server";

import { unstable_rethrow, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireSuperadmin } from "@/lib/auth/guards";
import {
  assertCsrf,
  errorState,
  readString,
  successState,
  toErrorState,
} from "@/lib/action";
import type { ActionState } from "@/lib/action";
import {
  shopCreateSchema,
  shopUpdateSchema,
  ownerAddSchema,
  resetPasswordSchema,
  zodErrors,
} from "@/lib/validation";
import {
  addOwner,
  archiveShop,
  createShop,
  reactivateShop,
  removeOwner,
  resetOwnerPassword,
  updateShop,
} from "@/lib/services/shops";
import { routes } from "@/lib/routes";
import { AppError } from "@/lib/errors";
import type { MessageKey } from "@/i18n/messages/uz-Latn";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function flash(path: string, key: "ok" | "error", value: string): string {
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}${key}=${encodeURIComponent(value)}`;
}

function toFieldErrors(errors: Record<string, string>): Record<string, MessageKey> {
  return Object.fromEntries(
    Object.entries(errors).map(([key, value]) => [key, value as MessageKey]),
  ) as Record<string, MessageKey>;
}

export async function createShopAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const { session } = await requireSuperadmin();
    assertCsrf(formData, session);

    const phones = formData.getAll("ownerPhone").map((value) => String(value));
    const names = formData.getAll("ownerName").map((value) => String(value));
    const passwords = formData.getAll("ownerPassword").map((value) => String(value));

    const owners = phones
      .map((phone, index) => ({
        phone,
        fullName: names[index] ?? "",
        password: passwords[index] ?? "",
      }))
      .filter((owner) => owner.phone.trim().length > 0 || owner.password.length > 0);

    const slug = readString(formData, "slug").trim();

    const parsed = shopCreateSchema.safeParse({
      name: readString(formData, "name"),
      address: readString(formData, "address"),
      orderPhone: readString(formData, "orderPhone"),
      ...(slug ? { slug } : {}),
      owners,
    });

    if (!parsed.success) {
      const result = zodErrors(parsed.error);
      return errorState(result.error, toFieldErrors(result.fieldErrors));
    }

    const created = await createShop(
      {
        name: parsed.data.name,
        address: parsed.data.address,
        orderPhone: parsed.data.orderPhone,
        slug: parsed.data.slug,
        owners: parsed.data.owners,
      },
      session.userId,
    );

    revalidatePath(routes.shops);
    redirect(flash(routes.shop(created.shopId), "ok", "admin.shop.created"));
  } catch (error) {
    unstable_rethrow(error);
    return toErrorState(error);
  }
}

export async function updateShopAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const { session } = await requireSuperadmin();
    assertCsrf(formData, session);

    const shopId = readString(formData, "shopId");
    if (!UUID_RE.test(shopId)) return errorState("errors.notFoundTitle");

    const parsed = shopUpdateSchema.safeParse({
      name: readString(formData, "name"),
      address: readString(formData, "address"),
      orderPhone: readString(formData, "orderPhone"),
      slug: readString(formData, "slug"),
    });

    if (!parsed.success) {
      const result = zodErrors(parsed.error);
      return errorState(result.error, toFieldErrors(result.fieldErrors));
    }

    const result = await updateShop(shopId, parsed.data, session.userId);
    revalidatePath(routes.shop(shopId));
    revalidatePath(routes.shops);

    return successState(
      result.slugChanged ? "admin.shop.slugChanged" : "admin.shop.saved",
    );
  } catch (error) {
    return toErrorState(error);
  }
}

export async function archiveShopAction(formData: FormData): Promise<void> {
  const shopId = readString(formData, "shopId");
  let errorKey: MessageKey | null = null;

  try {
    const { session } = await requireSuperadmin();
    assertCsrf(formData, session);
    if (!UUID_RE.test(shopId)) throw new AppError("errors.notFoundTitle");

    await archiveShop(shopId, session.userId);
    revalidatePath(routes.shop(shopId));
    revalidatePath(routes.shops);
  } catch (error) {
    unstable_rethrow(error);
    errorKey = error instanceof AppError ? (error.code as MessageKey) : "errors.generic";
  }

  const base = UUID_RE.test(shopId) ? routes.shop(shopId) : routes.shops;
  redirect(flash(base, errorKey ? "error" : "ok", errorKey ?? "admin.shop.archived"));
}

export async function reactivateShopAction(formData: FormData): Promise<void> {
  const shopId = readString(formData, "shopId");
  let errorKey: MessageKey | null = null;

  try {
    const { session } = await requireSuperadmin();
    assertCsrf(formData, session);
    if (!UUID_RE.test(shopId)) throw new AppError("errors.notFoundTitle");

    await reactivateShop(shopId, session.userId);
    revalidatePath(routes.shop(shopId));
    revalidatePath(routes.shops);
  } catch (error) {
    unstable_rethrow(error);
    errorKey = error instanceof AppError ? (error.code as MessageKey) : "errors.generic";
  }

  const base = UUID_RE.test(shopId) ? routes.shop(shopId) : routes.shops;
  redirect(flash(base, errorKey ? "error" : "ok", errorKey ?? "admin.shop.reactivated"));
}

export async function addOwnerAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const { session } = await requireSuperadmin();
    assertCsrf(formData, session);

    const shopId = readString(formData, "shopId");
    if (!UUID_RE.test(shopId)) return errorState("errors.notFoundTitle");

    const parsed = ownerAddSchema.safeParse({
      phone: readString(formData, "phone"),
      fullName: readString(formData, "fullName"),
      password: readString(formData, "password"),
    });
    if (!parsed.success) {
      const result = zodErrors(parsed.error);
      return errorState(result.error, toFieldErrors(result.fieldErrors));
    }

    await addOwner(shopId, parsed.data, session.userId);
    revalidatePath(routes.shop(shopId));
    revalidatePath(routes.shops);
    return successState("admin.shop.ownerAdded");
  } catch (error) {
    return toErrorState(error);
  }
}

export async function removeOwnerAction(formData: FormData): Promise<void> {
  const shopId = readString(formData, "shopId");
  let errorKey: MessageKey | null = null;

  try {
    const { session } = await requireSuperadmin();
    assertCsrf(formData, session);
    const userId = readString(formData, "userId");
    if (!UUID_RE.test(shopId) || !UUID_RE.test(userId)) {
      throw new AppError("errors.notFoundTitle");
    }

    await removeOwner(shopId, userId, session.userId);
    revalidatePath(routes.shop(shopId));
    revalidatePath(routes.shops);
  } catch (error) {
    unstable_rethrow(error);
    errorKey = error instanceof AppError ? (error.code as MessageKey) : "errors.generic";
  }

  const base = UUID_RE.test(shopId) ? routes.shop(shopId) : routes.shops;
  redirect(flash(base, errorKey ? "error" : "ok", errorKey ?? "admin.shop.ownerRemoved"));
}

export async function resetOwnerPasswordAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const { session } = await requireSuperadmin();
    assertCsrf(formData, session);

    const shopId = readString(formData, "shopId");
    if (!UUID_RE.test(shopId)) return errorState("errors.notFoundTitle");

    const parsed = resetPasswordSchema.safeParse({
      userId: readString(formData, "userId"),
      password: readString(formData, "password"),
    });
    if (!parsed.success) {
      const result = zodErrors(parsed.error);
      return errorState(result.error, toFieldErrors(result.fieldErrors));
    }

    await resetOwnerPassword(
      shopId,
      parsed.data.userId,
      parsed.data.password,
      session.userId,
    );
    revalidatePath(routes.shop(shopId));
    return successState("admin.shop.passwordResetDone");
  } catch (error) {
    return toErrorState(error);
  }
}
