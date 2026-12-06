import { z } from "zod";
import { normalizeUzPhone } from "@/lib/phone";
import { validateSlug } from "@/lib/slug";
import type { MessageKey } from "@/i18n/messages/uz-Latn";

export const phoneField = z
  .string()
  .trim()
  .min(1, "validation.required")
  .superRefine((value, ctx) => {
    if (!normalizeUzPhone(value)) {
      ctx.addIssue({ code: "custom", message: "validation.invalidPhone" });
    }
  })
  .transform((value) => normalizeUzPhone(value) as string);

export const passwordField = z
  .string()
  .min(10, "validation.passwordLength")
  .max(128, "validation.passwordLength");

export const fullNameField = z
  .string()
  .trim()
  .min(2, "validation.nameLength")
  .max(160, "validation.nameLength");

export const shopNameField = z
  .string()
  .trim()
  .min(2, "validation.nameLength")
  .max(160, "validation.nameLength");

export const slugField = z
  .string()
  .trim()
  .toLowerCase()
  .superRefine((value, ctx) => {
    const result = validateSlug(value);
    if (!result.ok) {
      ctx.addIssue({
        code: "custom",
        message:
          result.reason === "reserved"
            ? "validation.slugReserved"
            : "validation.slugFormat",
      });
    }
  })
  .transform((value) => value.trim().toLowerCase());

export const loginSchema = z.object({
  phone: phoneField,
  password: z.string().min(1, "validation.required").max(128),
});

export const shopCreateSchema = z.object({
  name: shopNameField,
  address: z.string().trim().min(3, "validation.required").max(500),
  orderPhone: phoneField,
  slug: slugField.optional(),
  owners: z
    .array(
      z.object({
        phone: phoneField,
        fullName: z.string().trim().max(160).optional().default(""),
        password: z.string().max(128).optional().default(""),
      }),
    )
    .min(1, "validation.required")
    .max(10),
});

export const shopUpdateSchema = z.object({
  name: shopNameField,
  address: z.string().trim().min(3, "validation.required").max(500),
  orderPhone: phoneField,
  slug: slugField,
});

export const ownerAddSchema = z.object({
  phone: phoneField,
  fullName: z.string().trim().max(160).optional().default(""),
  password: z.string().max(128).optional().default(""),
});

export const resetPasswordSchema = z.object({
  userId: z.string().uuid("validation.generic"),
  password: passwordField,
});

export const productSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "validation.nameLength")
      .max(160, "validation.nameLength"),
    description: z
      .string()
      .trim()
      .max(600, "validation.descriptionMax")
      .optional()
      .transform((value) => (value && value.length > 0 ? value : null)),
    sellUnit: z.enum(["BUKET", "DONA"]),
    flowerCount: z.coerce
      .number()
      .int("validation.flowerCountInvalid")
      .max(10_000)
      .optional(),
    priceUzs: z
      .string()
      .trim()
      .regex(/^\d{1,15}$/, "validation.priceInvalid")
      .transform((value) => BigInt(value))
      .refine((value) => value > 0n, "validation.priceInvalid"),
  })
  .superRefine((value, ctx) => {
    if (value.sellUnit === "BUKET" && (!value.flowerCount || value.flowerCount < 1)) {
      ctx.addIssue({
        code: "custom",
        path: ["flowerCount"],
        message: "validation.flowerCountInvalid",
      });
    }
  })
  .transform((value) => ({
    ...value,
    flowerCount: value.sellUnit === "DONA" ? 1 : (value.flowerCount as number),
  }));

export const orderSchema = z.object({
  customerName: z.string().trim().min(2, "validation.nameLength").max(160),
  customerPhone: phoneField,
  items: z
    .array(
      z.object({
        productId: z.string().uuid("validation.generic"),
        quantity: z.coerce
          .number()
          .int("validation.quantityInvalid")
          .min(1, "validation.quantityInvalid")
          .max(999, "validation.quantityInvalid"),
      }),
    )
    .min(1, "validation.quantityInvalid")
    .max(50, "validation.generic"),
  idempotencyKey: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{8,64}$/, "validation.generic"),
});

export const socialSchema = z.object({
  platform: z.enum(["INSTAGRAM", "TELEGRAM"]),
  url: z.string().trim().min(1, "validation.required").max(300, "validation.socialUrl"),
});

export const orderPhoneSchema = z.object({ phone: phoneField });

export type FieldErrorMap = Record<string, string>;

/**
 * Converts Zod issues into translation-key strings for the client. Custom
 * messages are already message keys like `validation.invalidPhone`.
 */
export function zodErrors(error: z.ZodError): {
  error: MessageKey;
  fieldErrors: FieldErrorMap;
} {
  const fieldErrors: FieldErrorMap = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? issue.path.join(".") : "_form";
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message.startsWith("validation.")
        ? issue.message
        : "validation.generic";
    }
  }
  const first = Object.values(fieldErrors)[0] ?? "validation.generic";
  return {
    error: (first.startsWith("validation.") ? first : "validation.generic") as MessageKey,
    fieldErrors,
  };
}

export function parseJson<T>(
  raw: FormDataEntryValue | null,
  schema: z.ZodType<T>,
): T | null {
  if (typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    const result = schema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
