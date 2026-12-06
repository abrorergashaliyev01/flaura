import { beforeEach, describe, expect, it } from "vitest";
import { db, createUser, resetDatabase } from "../helpers/db";
import {
  addOwner,
  archiveShop,
  createShop,
  getAdminShop,
  getShopSlugHistory,
  listAdminShops,
  reactivateShop,
  removeOwner,
  resetOwnerPassword,
  updateShop,
} from "@/lib/services/shops";
import { verifyPassword } from "@/lib/auth/password";
import { AppError } from "@/lib/errors";

const OWNER_PASSWORD = "OwnerPass123!";

let adminId: string;

beforeEach(async () => {
  await resetDatabase();
  const admin = await createUser({ systemRole: "SUPERADMIN", fullName: "Admin" });
  adminId = admin.id;
});

async function newShop(slug = "gul-buketi", ownerPhone = "+998901112233") {
  return createShop(
    {
      name: "Gul Buketi",
      address: "Toshkent, Chilonzor 1",
      orderPhone: "+998901112233",
      slug,
      owners: [
        { phone: ownerPhone, fullName: "Dilnoza Karimova", password: OWNER_PASSWORD },
      ],
    },
    adminId,
  );
}

describe("shop lifecycle", () => {
  it("creates a shop, owner account and membership atomically", async () => {
    const { shopId, slug } = await newShop();
    expect(slug).toBe("gul-buketi");

    const shop = await db.shop.findUniqueOrThrow({
      where: { id: shopId },
      include: { members: { include: { user: true } } },
    });
    expect(shop.status).toBe("ACTIVE");
    expect(shop.members).toHaveLength(1);
    expect(shop.members[0].role).toBe("SHOP_OWNER");
    expect(shop.members[0].user.phoneE164).toBe("+998901112233");
    expect(shop.members[0].user.systemRole).toBe("NONE");
    expect(await verifyPassword(shop.members[0].user.passwordHash, OWNER_PASSWORD)).toBe(
      true,
    );

    const audits = await db.auditLog.findMany({ where: { shopId } });
    expect(audits.map((row) => row.action)).toEqual(
      expect.arrayContaining(["SHOP_CREATE", "OWNER_ADD"]),
    );
    expect(JSON.stringify(audits)).not.toContain(OWNER_PASSWORD);
  });

  it("rejects duplicate slugs and reserved slugs", async () => {
    await newShop("gul-buketi");
    await expect(newShop("gul-buketi", "+998902223344")).rejects.toMatchObject({
      code: "validation.slugTaken",
    });
    await expect(newShop("admin", "+998902223344")).rejects.toBeInstanceOf(AppError);
  });

  it("auto-generates a slug from the shop name", async () => {
    const { slug } = await createShop(
      {
        name: "Atirgul Dükonı",
        address: "Samarqand, Registon 4",
        orderPhone: "+998901112233",
        owners: [{ phone: "+998901112233", fullName: "Aziza", password: OWNER_PASSWORD }],
      },
      adminId,
    );
    expect(slug).toMatch(/^[a-z0-9-]+$/);
    expect(slug.startsWith("atirgul")).toBe(true);
  });

  it("keeps the old slug as an alias after a rename", async () => {
    const { shopId } = await newShop("eski-nom");
    const result = await updateShop(
      shopId,
      {
        name: "Yangi nom",
        address: "Toshkent, Yangi ko'cha 2",
        orderPhone: "+998901112233",
        slug: "yangi-nom",
      },
      adminId,
    );
    expect(result).toEqual({ slugChanged: true, slug: "yangi-nom" });

    const aliases = await db.shopSlugAlias.findMany({ where: { shopId } });
    expect(aliases.map((row) => row.slug)).toEqual(["eski-nom"]);
    expect(await getShopSlugHistory(shopId)).toEqual(["yangi-nom", "eski-nom"]);

    // The alias now occupies the old name.
    await expect(newShop("eski-nom", "+998902223344")).rejects.toMatchObject({
      code: "validation.slugTaken",
    });
  });

  it("archives and reactivates without deleting history", async () => {
    const { shopId } = await newShop();
    const product = await db.product.create({
      data: {
        shopId,
        name: "Saqlanadigan buket",
        sellUnit: "BUKET",
        flowerCount: 5,
        priceUzs: 100_000n,
      },
    });

    await archiveShop(shopId, adminId);
    const archived = await db.shop.findUniqueOrThrow({ where: { id: shopId } });
    expect(archived.status).toBe("ARCHIVED");
    expect(archived.archivedAt).not.toBeNull();
    expect(await db.product.count({ where: { shopId } })).toBe(1);
    expect(product.id).toBeTruthy();

    await reactivateShop(shopId, adminId);
    const active = await db.shop.findUniqueOrThrow({ where: { id: shopId } });
    expect(active.status).toBe("ACTIVE");
    expect(active.archivedAt).toBeNull();

    const actions = await db.auditLog.findMany({
      where: { shopId },
      select: { action: true },
    });
    expect(actions.map((row) => row.action)).toEqual(
      expect.arrayContaining(["SHOP_ARCHIVE", "SHOP_REACTIVATE"]),
    );
  });
});

describe("owner management", () => {
  it("adds an existing user without creating a duplicate account", async () => {
    const { shopId } = await newShop();
    const existing = await createUser({
      fullName: "Ikkinchi Egasi",
      phone: "+998905556677",
    });

    await addOwner(shopId, { phone: existing.phoneE164 }, adminId);
    const members = await db.shopMember.findMany({
      where: { shopId },
      include: { user: true },
    });
    expect(members).toHaveLength(2);
    expect(members.find((row) => row.userId === existing.id)?.isActive).toBe(true);
    expect(await db.user.count()).toBe(3); // admin + owner + existing
  });

  it("prevents removing the last active owner and supports soft removal", async () => {
    const { shopId } = await newShop();
    const owner = await db.shopMember.findFirstOrThrow({ where: { shopId } });
    const second = await createUser({ fullName: "Second", phone: "+998905556677" });
    await addOwner(shopId, { phone: second.phoneE164 }, adminId);

    await removeOwner(shopId, owner.userId, adminId);
    const remaining = await db.shopMember.findMany({ where: { shopId } });
    expect(remaining.find((row) => row.userId === owner.userId)?.isActive).toBe(false);
    expect(remaining.find((row) => row.userId === second.id)?.isActive).toBe(true);

    await expect(removeOwner(shopId, second.id, adminId)).rejects.toMatchObject({
      code: "errors.lastOwner",
    });
  });

  it("resets an owner password and revokes their sessions", async () => {
    const { shopId } = await newShop();
    const owner = await db.shopMember.findFirstOrThrow({ where: { shopId } });
    await db.session.create({
      data: {
        userId: owner.userId,
        tokenHash: "a".repeat(64),
        csrfToken: "b".repeat(64),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    await resetOwnerPassword(shopId, owner.userId, "NewOwnerPass123!", adminId);
    const user = await db.user.findUniqueOrThrow({ where: { id: owner.userId } });
    expect(await verifyPassword(user.passwordHash, "NewOwnerPass123!")).toBe(true);
    expect(await db.session.count({ where: { userId: owner.userId } })).toBe(0);

    const auditRows = await db.auditLog.findMany({
      where: { action: "OWNER_PASSWORD_RESET" },
    });
    expect(auditRows).toHaveLength(1);
    expect(JSON.stringify(auditRows)).not.toContain("NewOwnerPass123!");
  });
});

describe("admin read models", () => {
  it("lists shops with counts and filters by status/search", async () => {
    const first = await newShop("birinchi-gul", "+998901112233");
    const second = await newShop("ikkinchi-gul", "+998902223344");
    await archiveShop(second.shopId, adminId);

    const all = await listAdminShops({ status: "ALL" });
    expect(all.total).toBe(2);
    expect(all.items).toHaveLength(2);
    expect(all.items[0]).not.toHaveProperty("address");

    const archived = await listAdminShops({ status: "ARCHIVED" });
    expect(archived.items.map((row) => row.id)).toEqual([second.shopId]);

    const search = await listAdminShops({ q: "birinchi" });
    expect(search.items.map((row) => row.id)).toEqual([first.shopId]);
  });

  it("includes address only in the superadmin detail model", async () => {
    const { shopId } = await newShop();
    const detail = await getAdminShop(shopId);
    expect(detail?.address).toBe("Toshkent, Chilonzor 1");
    expect(detail?.owners).toHaveLength(1);
  });
});
