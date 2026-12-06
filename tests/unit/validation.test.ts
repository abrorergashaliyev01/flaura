import { describe, expect, it } from "vitest";
import {
  loginSchema,
  orderSchema,
  productSchema,
  shopCreateSchema,
  socialSchema,
  zodErrors,
} from "@/lib/validation";

describe("login schema", () => {
  it("normalizes the phone and keeps the password opaque", () => {
    const result = loginSchema.parse({ phone: "90 123 45 67", password: "secret" });
    expect(result.phone).toBe("+998901234567");
    expect(result.password).toBe("secret");
  });

  it("rejects foreign phones", () => {
    const result = loginSchema.safeParse({ phone: "+12025550100", password: "secret" });
    expect(result.success).toBe(false);
  });
});

describe("product schema", () => {
  it("requires a flower count for bouquets and forces 1 for single stems", () => {
    const bouquet = productSchema.parse({
      name: "Atirgul buketi",
      sellUnit: "BUKET",
      flowerCount: "15",
      priceUzs: "450000",
    });
    expect(bouquet).toMatchObject({ flowerCount: 15, priceUzs: 450000n });

    const single = productSchema.parse({
      name: "Bitta atirgul",
      sellUnit: "DONA",
      priceUzs: "25000",
    });
    expect(single.flowerCount).toBe(1);

    const invalid = productSchema.safeParse({
      name: "Buket",
      sellUnit: "BUKET",
      priceUzs: "1000",
    });
    expect(invalid.success).toBe(false);
  });

  it("rejects non-integer, zero and oversized prices", () => {
    for (const priceUzs of ["0", "-5", "12.5", "abc", "1234567890123456"]) {
      expect(
        productSchema.safeParse({ name: "Gul", sellUnit: "DONA", priceUzs }).success,
      ).toBe(false);
    }
  });

  it("keeps the description optional, trims it and caps it at 600 characters", () => {
    const base = { name: "Gul", sellUnit: "DONA" as const, priceUzs: "25000" };

    expect(productSchema.parse(base).description).toBeNull();
    expect(
      productSchema.parse({ ...base, description: "  Atlas lenta bilan  " }).description,
    ).toBe("Atlas lenta bilan");
    expect(productSchema.parse({ ...base, description: "" }).description).toBeNull();
    expect(
      productSchema.safeParse({ ...base, description: "a".repeat(601) }).success,
    ).toBe(false);
    expect(
      productSchema.safeParse({ ...base, description: "a".repeat(600) }).success,
    ).toBe(true);
  });
});

describe("order schema", () => {
  it("validates customer data, quantities and idempotency keys", () => {
    const parsed = orderSchema.parse({
      customerName: "Ali Valiyev",
      customerPhone: "+998 90 111 22 33",
      items: [{ productId: "0b7c3f0e-6a8f-4d2a-9d9b-2f4f7f6f6f6f", quantity: "2" }],
      idempotencyKey: "abcdefgh12345678",
    });
    expect(parsed.customerPhone).toBe("+998901112233");
    expect(parsed.items[0].quantity).toBe(2);

    expect(
      orderSchema.safeParse({
        customerName: "A",
        customerPhone: "+998901112233",
        items: [],
        idempotencyKey: "short",
      }).success,
    ).toBe(false);
  });
});

describe("shop and social schemas", () => {
  it("requires at least one owner and a valid slug", () => {
    const base = {
      name: "Gul Buketi",
      address: "Toshkent, Chilonzor 1",
      orderPhone: "+998901112233",
      owners: [{ phone: "+998901112233", fullName: "Ali", password: "TestPassword123!" }],
    };
    expect(shopCreateSchema.safeParse(base).success).toBe(true);
    expect(
      shopCreateSchema.safeParse({
        ...base,
        owners: [{ phone: "+998901112233", fullName: "Ali", password: "Abc123" }],
      }).success,
    ).toBe(true);
    expect(shopCreateSchema.safeParse({ ...base, owners: [] }).success).toBe(false);
    expect(shopCreateSchema.safeParse({ ...base, slug: "admin" }).success).toBe(false);
    expect(shopCreateSchema.safeParse({ ...base, slug: "valid-slug" }).success).toBe(
      true,
    );
  });

  it("accepts only the two supported social platforms", () => {
    expect(socialSchema.safeParse({ platform: "INSTAGRAM", url: "gul" }).success).toBe(
      true,
    );
    expect(socialSchema.safeParse({ platform: "FACEBOOK", url: "gul" }).success).toBe(
      false,
    );
    expect(socialSchema.safeParse({ platform: "TELEGRAM", url: "" }).success).toBe(false);
  });

  it("maps zod issues to translation keys", () => {
    const result = loginSchema.safeParse({ phone: "", password: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const mapped = zodErrors(result.error);
      expect(mapped.error).toBe("validation.required");
      expect(mapped.fieldErrors.phone).toBe("validation.required");
      expect(mapped.fieldErrors.password).toBe("validation.required");
    }
  });
});
