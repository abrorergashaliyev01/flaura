import { beforeEach, describe, expect, it } from "vitest";
import { db, createShopWithOwner, resetDatabase } from "../helpers/db";
import {
  canAccessAdmin,
  canAccessShop,
  canViewArchivedShopHistory,
} from "@/lib/auth/permissions";
import { csrfMatches } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import {
  burnPasswordTime,
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from "@/lib/auth/password";
import { getObject, isValidStorageKey, putObject } from "@/lib/storage";

describe("authorization matrix", () => {
  const shop = { id: "shop-1", status: "ACTIVE" as const };
  const membership = {
    shopId: "shop-1",
    userId: "user-1",
    isActive: true,
    role: "SHOP_OWNER" as const,
  };
  const owner = { userId: "user-1", isActive: true, systemRole: "NONE" as const };

  it("only active superadmins reach the platform admin", () => {
    expect(
      canAccessAdmin({ userId: "a", isActive: true, systemRole: "SUPERADMIN" }),
    ).toBe(true);
    expect(
      canAccessAdmin({ userId: "a", isActive: false, systemRole: "SUPERADMIN" }),
    ).toBe(false);
    expect(canAccessAdmin(owner)).toBe(false);
    expect(canAccessAdmin(null)).toBe(false);
  });

  it("requires an active membership for the exact current tenant", () => {
    expect(canAccessShop(owner, shop, membership)).toBe(true);
    expect(canAccessShop(owner, { ...shop, id: "shop-2" }, membership)).toBe(false);
    expect(canAccessShop(owner, shop, { ...membership, shopId: "shop-2" })).toBe(false);
    expect(canAccessShop(owner, shop, { ...membership, userId: "user-2" })).toBe(false);
    expect(canAccessShop(owner, shop, { ...membership, isActive: false })).toBe(false);
  });

  it("closes shop access for archived shops and superadmins", () => {
    expect(canAccessShop(owner, { ...shop, status: "ARCHIVED" }, membership)).toBe(false);
    expect(
      canAccessShop(
        { userId: "admin", isActive: true, systemRole: "SUPERADMIN" },
        shop,
        membership,
      ),
    ).toBe(false);
    expect(canAccessShop({ ...owner, isActive: false }, shop, membership)).toBe(false);
    expect(canAccessShop(owner, shop, null)).toBe(false);
  });

  it("lets only superadmins view archived shop history", () => {
    expect(
      canViewArchivedShopHistory({
        userId: "a",
        isActive: true,
        systemRole: "SUPERADMIN",
      }),
    ).toBe(true);
    expect(canViewArchivedShopHistory(owner)).toBe(false);
    expect(canViewArchivedShopHistory(null)).toBe(false);
  });
});

describe("password and CSRF controls", () => {
  it("enforces the password length policy", () => {
    expect(validatePasswordStrength("12345")).toBe(false);
    expect(validatePasswordStrength("123456")).toBe(true);
    expect(validatePasswordStrength("1234567890")).toBe(true);
    expect(validatePasswordStrength("x".repeat(129))).toBe(false);
  });

  it("hashes with Argon2 and verifies without storing plaintext", async () => {
    const hash = await hashPassword("CorrectHorse123!");
    expect(hash).not.toContain("CorrectHorse123!");
    expect(hash.startsWith("$argon2")).toBe(true);
    expect(await verifyPassword(hash, "CorrectHorse123!")).toBe(true);
    expect(await verifyPassword(hash, "wrong")).toBe(false);
    expect(await verifyPassword("not-a-hash", "CorrectHorse123!")).toBe(false);
    await expect(burnPasswordTime("whatever")).resolves.toBeUndefined();
  });

  it("compares CSRF tokens in constant time and rejects short values", () => {
    const session = { csrfToken: "a".repeat(64) };
    expect(csrfMatches(session, "a".repeat(64))).toBe(true);
    expect(csrfMatches(session, "a".repeat(63))).toBe(false);
    expect(csrfMatches(session, "short")).toBe(false);
    expect(csrfMatches(session, undefined)).toBe(false);
    expect(csrfMatches(session, ["a".repeat(64)])).toBe(false);
  });
});

describe("storage key hardening", () => {
  it("accepts only the generated key shape and blocks traversal", async () => {
    expect(isValidStorageKey("a".repeat(36) + "/" + "b".repeat(36) + ".webp")).toBe(true);
    for (const key of [
      "../etc/passwd",
      "a/../../b.webp",
      "/absolute.webp",
      "a//b.webp",
      "a\\b.webp",
      "",
    ]) {
      expect(isValidStorageKey(key)).toBe(false);
      expect(await getObject(key)).toBeNull();
    }
    await expect(
      putObject("../escape.webp", new Uint8Array([1]), "image/webp"),
    ).rejects.toThrow();
  });
});

describe("audit redaction", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("redacts secrets, tokens and password hashes from metadata", async () => {
    const { shop, owner } = await createShopWithOwner();
    await audit(db, {
      action: "SECURITY_TEST",
      entityType: "shop",
      entityId: shop.id,
      actorUserId: owner.id,
      shopId: shop.id,
      metadata: {
        password: "Plaintext123!",
        passwordHash: "$argon2id$...",
        sessionToken: "raw-token",
        nested: { csrfToken: "csrf-secret-value", safe: "visible" },
        count: 2,
      },
    });

    const row = await db.auditLog.findFirstOrThrow({
      where: { action: "SECURITY_TEST" },
    });
    const serialized = JSON.stringify(row.metadata);
    expect(serialized).not.toContain("Plaintext123!");
    expect(serialized).not.toContain("raw-token");
    expect(serialized).not.toContain("$argon2id$");
    expect(serialized).not.toContain("csrf-secret-value");
    expect(serialized).toContain("visible");
    expect(serialized).toContain("2");
  });
});
