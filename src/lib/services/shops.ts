import type { Prisma, ShopStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { generateSlug, validateSlug, RESERVED_SLUGS } from "@/lib/slug";
import { hashPassword, validatePasswordStrength } from "@/lib/auth/password";
import { AUDIT, audit } from "@/lib/audit";
import { normalizeUzPhone } from "@/lib/phone";

type Tx = Prisma.TransactionClient;

export type OwnerInput = {
  phone: string;
  fullName?: string;
  password?: string;
};

export type CreateShopInput = {
  name: string;
  address: string;
  orderPhone: string;
  slug?: string;
  owners: OwnerInput[];
};

async function isSlugTaken(tx: Tx, slug: string): Promise<boolean> {
  const [shop, alias] = await Promise.all([
    tx.shop.findUnique({ where: { slug }, select: { id: true } }),
    tx.shopSlugAlias.findUnique({ where: { slug }, select: { id: true } }),
  ]);
  return Boolean(shop || alias);
}

async function chooseAvailableSlug(
  tx: Tx,
  name: string,
  explicit?: string,
): Promise<string> {
  if (explicit) {
    const validation = validateSlug(explicit);
    if (!validation.ok)
      throw new AppError(
        validation.reason === "reserved"
          ? "validation.slugReserved"
          : "validation.slugFormat",
      );
    if (await isSlugTaken(tx, validation.slug))
      throw new AppError("validation.slugTaken");
    return validation.slug;
  }

  const base = generateSlug(name);
  for (let index = 0; index < 1000; index += 1) {
    const suffix = index === 0 ? "" : `-${index + 1}`;
    const candidate = `${base.slice(0, 63 - suffix.length)}${suffix}`;
    if (RESERVED_SLUGS.has(candidate)) continue;
    if (!(await isSlugTaken(tx, candidate))) return candidate;
  }
  throw new AppError("validation.slugTaken");
}

type PreparedOwner = {
  phone: string;
  existingUserId?: string;
  fullName: string;
  passwordHash?: string;
};

async function prepareOwners(inputs: OwnerInput[]): Promise<PreparedOwner[]> {
  const deduped = new Map<string, OwnerInput>();
  for (const input of inputs) {
    const phone = normalizeUzPhone(input.phone);
    if (!phone) throw new AppError("validation.invalidPhone", "owners");
    if (!deduped.has(phone)) deduped.set(phone, { ...input, phone });
  }
  if (deduped.size === 0) throw new AppError("validation.required", "owners");

  const existing = await prisma.user.findMany({
    where: { phoneE164: { in: [...deduped.keys()] } },
    select: { id: true, phoneE164: true, systemRole: true, isActive: true },
  });
  const byPhone = new Map(existing.map((user) => [user.phoneE164, user]));

  const prepared: PreparedOwner[] = [];
  for (const [phone, input] of deduped) {
    const user = byPhone.get(phone);
    if (user) {
      if (user.systemRole === "SUPERADMIN")
        throw new AppError("errors.cannotAddAdmin", "owners");
      if (!user.isActive) throw new AppError("errors.userInactive", "owners");
      prepared.push({ phone, existingUserId: user.id, fullName: "" });
      continue;
    }

    const fullName = (input.fullName ?? "").trim();
    const password = input.password ?? "";
    if (fullName.length < 2) throw new AppError("validation.nameLength", "owners");
    if (!validatePasswordStrength(password)) {
      throw new AppError("validation.passwordLength", "owners");
    }
    prepared.push({
      phone,
      fullName,
      passwordHash: await hashPassword(password),
    });
  }
  return prepared;
}

export async function createShop(
  input: CreateShopInput,
  actorUserId: string,
): Promise<{ shopId: string; slug: string }> {
  const preparedOwners = await prepareOwners(input.owners);

  try {
    return await prisma.$transaction(async (tx) => {
      const slug = await chooseAvailableSlug(tx, input.name, input.slug);
      const shop = await tx.shop.create({
        data: {
          name: input.name,
          slug,
          address: input.address,
          orderPhone: input.orderPhone,
          status: "ACTIVE",
        },
        select: { id: true, slug: true, name: true },
      });

      await audit(tx, {
        action: AUDIT.SHOP_CREATE,
        entityType: "shop",
        entityId: shop.id,
        actorUserId,
        shopId: shop.id,
        metadata: { slug: shop.slug, ownerCount: preparedOwners.length },
      });

      for (const owner of preparedOwners) {
        let userId = owner.existingUserId;
        if (!userId) {
          const user = await tx.user.create({
            data: {
              fullName: owner.fullName,
              phoneE164: owner.phone,
              passwordHash: owner.passwordHash as string,
              systemRole: "NONE",
            },
            select: { id: true },
          });
          userId = user.id;
        }

        await tx.shopMember.upsert({
          where: { shopId_userId: { shopId: shop.id, userId } },
          update: { isActive: true, createdByUserId: actorUserId },
          create: {
            shopId: shop.id,
            userId,
            role: "SHOP_OWNER",
            isActive: true,
            createdByUserId: actorUserId,
          },
        });

        await audit(tx, {
          action: AUDIT.OWNER_ADD,
          entityType: "shop_member",
          entityId: userId,
          actorUserId,
          shopId: shop.id,
          metadata: { userId },
        });
      }

      return { shopId: shop.id, slug: shop.slug };
    });
  } catch (error) {
    if (isUniqueViolation(error, "slug"))
      throw new AppError("validation.slugTaken", "slug");
    if (isUniqueViolation(error, "phone_e164")) {
      throw new AppError("validation.invalidPhone", "owners");
    }
    throw error;
  }
}

function isUniqueViolation(error: unknown, field: string): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: string }).code;
  if (code !== "P2002") return false;
  const target = (error as { meta?: { target?: unknown } }).meta?.target;
  if (typeof target === "string") return target.includes(field);
  if (Array.isArray(target)) return target.some((entry) => String(entry).includes(field));
  return false;
}

export async function updateShop(
  shopId: string,
  input: { name: string; address: string; orderPhone: string; slug: string },
  actorUserId: string,
): Promise<{ slugChanged: boolean; slug: string }> {
  const validation = validateSlug(input.slug);
  if (!validation.ok) {
    throw new AppError(
      validation.reason === "reserved"
        ? "validation.slugReserved"
        : "validation.slugFormat",
      "slug",
    );
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const shop = await tx.shop.findUnique({
        where: { id: shopId },
        select: { id: true, slug: true, status: true },
      });
      if (!shop) throw new AppError("errors.notFoundTitle");

      const slugChanged = shop.slug !== validation.slug;
      if (slugChanged && (await isSlugTaken(tx, validation.slug))) {
        throw new AppError("validation.slugTaken", "slug");
      }

      await tx.shop.update({
        where: { id: shopId },
        data: {
          name: input.name,
          address: input.address,
          orderPhone: input.orderPhone,
          slug: validation.slug,
        },
      });

      if (slugChanged) {
        await tx.shopSlugAlias.create({ data: { shopId, slug: shop.slug } });
        await audit(tx, {
          action: AUDIT.SHOP_SLUG_CHANGE,
          entityType: "shop",
          entityId: shopId,
          actorUserId,
          shopId,
          metadata: { from: shop.slug, to: validation.slug },
        });
      }

      await audit(tx, {
        action: AUDIT.SHOP_UPDATE,
        entityType: "shop",
        entityId: shopId,
        actorUserId,
        shopId,
        metadata: { fields: ["name", "address", "orderPhone"], slugChanged },
      });

      return { slugChanged, slug: validation.slug };
    });
  } catch (error) {
    if (isUniqueViolation(error, "slug"))
      throw new AppError("validation.slugTaken", "slug");
    throw error;
  }
}

export async function archiveShop(
  shopId: string,
  actorUserId: string,
  requestId?: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const shop = await tx.shop.findUnique({
      where: { id: shopId },
      select: { status: true },
    });
    if (!shop) throw new AppError("errors.notFoundTitle");
    if (shop.status === "ARCHIVED") return;

    await tx.shop.update({
      where: { id: shopId },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });
    await audit(tx, {
      action: AUDIT.SHOP_ARCHIVE,
      entityType: "shop",
      entityId: shopId,
      actorUserId,
      shopId,
      requestId,
      metadata: { previousStatus: shop.status },
    });
  });
}

export async function reactivateShop(
  shopId: string,
  actorUserId: string,
  requestId?: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const shop = await tx.shop.findUnique({
      where: { id: shopId },
      select: { status: true },
    });
    if (!shop) throw new AppError("errors.notFoundTitle");
    if (shop.status === "ACTIVE") return;

    await tx.shop.update({
      where: { id: shopId },
      data: { status: "ACTIVE", archivedAt: null },
    });
    await audit(tx, {
      action: AUDIT.SHOP_REACTIVATE,
      entityType: "shop",
      entityId: shopId,
      actorUserId,
      shopId,
      requestId,
      metadata: { previousStatus: shop.status },
    });
  });
}

export async function addOwner(
  shopId: string,
  input: OwnerInput,
  actorUserId: string,
): Promise<void> {
  const [prepared] = await prepareOwners([input]);

  await prisma.$transaction(async (tx) => {
    const shop = await tx.shop.findUnique({
      where: { id: shopId },
      select: { id: true },
    });
    if (!shop) throw new AppError("errors.notFoundTitle");

    let userId = prepared.existingUserId;
    if (!userId) {
      const user = await tx.user.create({
        data: {
          fullName: prepared.fullName,
          phoneE164: prepared.phone,
          passwordHash: prepared.passwordHash as string,
          systemRole: "NONE",
        },
        select: { id: true },
      });
      userId = user.id;
    }

    const existing = await tx.shopMember.findUnique({
      where: { shopId_userId: { shopId, userId } },
      select: { id: true, isActive: true },
    });
    if (existing?.isActive) return;

    await tx.shopMember.upsert({
      where: { shopId_userId: { shopId, userId } },
      update: { isActive: true, createdByUserId: actorUserId },
      create: {
        shopId,
        userId,
        role: "SHOP_OWNER",
        isActive: true,
        createdByUserId: actorUserId,
      },
    });

    await audit(tx, {
      action: AUDIT.OWNER_ADD,
      entityType: "shop_member",
      entityId: userId,
      actorUserId,
      shopId,
      metadata: { userId },
    });
  });
}

export async function removeOwner(
  shopId: string,
  userId: string,
  actorUserId: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const activeCount = await tx.shopMember.count({
      where: { shopId, isActive: true, role: "SHOP_OWNER" },
    });
    if (activeCount <= 1) {
      const targetActive = await tx.shopMember.findUnique({
        where: { shopId_userId: { shopId, userId } },
        select: { isActive: true },
      });
      if (targetActive?.isActive) throw new AppError("errors.lastOwner");
    }

    const result = await tx.shopMember.updateMany({
      where: { shopId, userId },
      data: { isActive: false },
    });
    if (result.count === 0) throw new AppError("errors.notFoundTitle");

    await audit(tx, {
      action: AUDIT.OWNER_REMOVE,
      entityType: "shop_member",
      entityId: userId,
      actorUserId,
      shopId,
      metadata: { userId },
    });
  });
}

export async function resetOwnerPassword(
  shopId: string,
  userId: string,
  newPassword: string,
  actorUserId: string,
): Promise<void> {
  if (!validatePasswordStrength(newPassword)) {
    throw new AppError("validation.passwordLength", "password");
  }
  if (!newPassword) throw new AppError("validation.required", "password");

  const membership = await prisma.shopMember.findUnique({
    where: { shopId_userId: { shopId, userId } },
    select: { id: true },
  });
  if (!membership) throw new AppError("errors.notFoundTitle");

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId } });
    await audit(tx, {
      action: AUDIT.OWNER_PASSWORD_RESET,
      entityType: "user",
      entityId: userId,
      actorUserId,
      shopId,
      metadata: { userId },
    });
  });
}

export async function updateShopOrderPhone(
  shopId: string,
  orderPhone: string,
  actorUserId: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const shop = await tx.shop.findUnique({
      where: { id: shopId },
      select: { orderPhone: true },
    });
    if (!shop) throw new AppError("errors.notFoundTitle");

    await tx.shop.update({ where: { id: shopId }, data: { orderPhone } });
    await audit(tx, {
      action: AUDIT.ORDER_PHONE_UPDATE,
      entityType: "shop",
      entityId: shopId,
      actorUserId,
      shopId,
      metadata: { changed: shop.orderPhone !== orderPhone },
    });
  });
}

/** Slugs of a shop (canonical + aliases), used by admin UI and QR checks. */
export async function getShopSlugHistory(shopId: string): Promise<string[]> {
  const [shop, aliases] = await Promise.all([
    prisma.shop.findUnique({ where: { id: shopId }, select: { slug: true } }),
    prisma.shopSlugAlias.findMany({
      where: { shopId },
      select: { slug: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return [shop?.slug ?? "", ...aliases.map((alias) => alias.slug)].filter(Boolean);
}

/* -------------------------------------------------------------------------- */
/* Admin (superadmin) read models                                            */
/* -------------------------------------------------------------------------- */

const ADMIN_PAGE_SIZE = 12;

export type AdminShopRow = {
  id: string;
  name: string;
  slug: string;
  status: ShopStatus;
  createdAt: Date;
  archivedAt: Date | null;
  counts: { products: number; orders: number; owners: number };
};

export type AdminShopQuery = {
  q?: string;
  status?: "ALL" | ShopStatus;
  page?: number;
};

export async function listAdminShops(query: AdminShopQuery): Promise<{
  items: AdminShopRow[];
  total: number;
  page: number;
  pageCount: number;
}> {
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const q = query.q?.trim() ?? "";
  const where: Prisma.ShopWhereInput = {
    ...(query.status && query.status !== "ALL" ? { status: query.status } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { slug: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.shop.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        createdAt: true,
        archivedAt: true,
        _count: {
          select: {
            products: true,
            orders: true,
            members: { where: { isActive: true, role: "SHOP_OWNER" } },
          },
        },
      },
    }),
    prisma.shop.count({ where }),
  ]);

  return {
    items: rows.map(({ _count, ...shop }) => ({
      ...shop,
      counts: {
        products: _count.products,
        orders: _count.orders,
        owners: _count.members,
      },
    })),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)),
  };
}

export async function getAdminShopStats(): Promise<{
  total: number;
  active: number;
  archived: number;
  orders: number;
}> {
  const [total, active, archived, orders] = await Promise.all([
    prisma.shop.count(),
    prisma.shop.count({ where: { status: "ACTIVE" } }),
    prisma.shop.count({ where: { status: "ARCHIVED" } }),
    prisma.order.count(),
  ]);
  return { total, active, archived, orders };
}

export type AdminOwner = {
  membershipId: string;
  userId: string;
  fullName: string;
  phoneE164: string;
  isActive: boolean;
  userActive: boolean;
  systemRole: "SUPERADMIN" | "NONE";
  joinedAt: Date;
};

export type AdminShopDetail = {
  id: string;
  name: string;
  slug: string;
  address: string;
  orderPhone: string;
  status: ShopStatus;
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
  counts: { products: number; orders: number };
  owners: AdminOwner[];
};

export async function getAdminShop(shopId: string): Promise<AdminShopDetail | null> {
  const shop = await prisma.shop.findUnique({
    where: { id: shopId },
    select: {
      id: true,
      name: true,
      slug: true,
      address: true,
      orderPhone: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      archivedAt: true,
      _count: { select: { products: true, orders: true } },
      members: {
        orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
        select: {
          id: true,
          userId: true,
          isActive: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              fullName: true,
              phoneE164: true,
              isActive: true,
              systemRole: true,
            },
          },
        },
      },
    },
  });
  if (!shop) return null;

  return {
    id: shop.id,
    name: shop.name,
    slug: shop.slug,
    address: shop.address,
    orderPhone: shop.orderPhone,
    status: shop.status,
    createdAt: shop.createdAt,
    updatedAt: shop.updatedAt,
    archivedAt: shop.archivedAt,
    counts: shop._count,
    owners: shop.members.map((member) => ({
      membershipId: member.id,
      userId: member.userId,
      fullName: member.user.fullName,
      phoneE164: member.user.phoneE164,
      isActive: member.isActive,
      userActive: member.user.isActive,
      systemRole: member.user.systemRole,
      joinedAt: member.createdAt,
    })),
  };
}
