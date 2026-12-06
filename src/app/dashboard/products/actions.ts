"use server";

import { unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireShopOwner } from "@/lib/auth/guards";
import {
  assertCsrf,
  errorState,
  readString,
  readStrings,
  successState,
  toErrorState,
  type ActionState,
} from "@/lib/action";
import { productSchema, zodErrors } from "@/lib/validation";
import { createProduct, deleteProduct, updateProduct } from "@/lib/services/products";
import { routes } from "@/lib/routes";
import { AppError } from "@/lib/errors";
import type { MessageKey } from "@/i18n/messages/uz-Latn";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function flash(path: string, key: "ok" | "error", value: string): string {
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}${key}=${encodeURIComponent(value)}`;
}

function uploads(formData: FormData): File[] {
  return formData
    .getAll("images")
    .filter((value): value is File => typeof value !== "string" && value.size > 0);
}

function toFieldErrors(errors: Record<string, string>): Record<string, MessageKey> {
  return Object.fromEntries(
    Object.entries(errors).map(([key, value]) => [key, value as MessageKey]),
  ) as Record<string, MessageKey>;
}

export async function createProductAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const access = await requireShopOwner();
    assertCsrf(formData, access.session);

    const parsed = productSchema.safeParse({
      name: readString(formData, "name"),
      description: readString(formData, "description"),
      sellUnit: readString(formData, "sellUnit"),
      flowerCount: readString(formData, "flowerCount") || undefined,
      priceUzs: readString(formData, "priceUzs"),
    });
    if (!parsed.success) {
      const result = zodErrors(parsed.error);
      return errorState(result.error, toFieldErrors(result.fieldErrors));
    }

    await createProduct(
      access.shop.id,
      parsed.data,
      uploads(formData),
      access.session.userId,
    );
    revalidatePath(routes.dashboardProducts);
    revalidatePath(routes.storefront);
    return successState(
      "products.created",
      flash(routes.dashboardProducts, "ok", "products.created"),
    );
  } catch (error) {
    unstable_rethrow(error);
    return toErrorState(error);
  }
}

export async function updateProductAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const access = await requireShopOwner();
    assertCsrf(formData, access.session);

    const productId = readString(formData, "productId");
    if (!UUID_RE.test(productId)) return errorState("errors.notFoundTitle");

    const parsed = productSchema.safeParse({
      name: readString(formData, "name"),
      description: readString(formData, "description"),
      sellUnit: readString(formData, "sellUnit"),
      flowerCount: readString(formData, "flowerCount") || undefined,
      priceUzs: readString(formData, "priceUzs"),
    });
    if (!parsed.success) {
      const result = zodErrors(parsed.error);
      return errorState(result.error, toFieldErrors(result.fieldErrors));
    }

    await updateProduct(
      access.shop.id,
      productId,
      parsed.data,
      uploads(formData),
      readStrings(formData, "keepImage"),
      access.session.userId,
    );
    revalidatePath(routes.dashboardProducts);
    revalidatePath(routes.dashboardProduct(productId));
    revalidatePath(routes.dashboardProductEdit(productId));
    revalidatePath(routes.storefront);
    revalidatePath(routes.product(productId));
    return successState(
      "products.updated",
      flash(routes.dashboardProducts, "ok", "products.updated"),
    );
  } catch (error) {
    unstable_rethrow(error);
    return toErrorState(error);
  }
}

export async function deleteProductAction(formData: FormData): Promise<ActionState> {
  const productId = readString(formData, "productId");
  let errorKey: MessageKey | null = null;

  try {
    const access = await requireShopOwner();
    assertCsrf(formData, access.session);
    if (!UUID_RE.test(productId)) throw new AppError("errors.notFoundTitle");

    await deleteProduct(access.shop.id, productId, access.session.userId);
    revalidatePath(routes.dashboardProducts);
    revalidatePath(routes.storefront);
  } catch (error) {
    unstable_rethrow(error);
    errorKey = error instanceof AppError ? (error.code as MessageKey) : "errors.generic";
  }

  return successState(
    errorKey ?? "products.deleted",
    flash(
      routes.dashboardProducts,
      errorKey ? "error" : "ok",
      errorKey ?? "products.deleted",
    ),
  );
}
