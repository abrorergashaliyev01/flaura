import { randomUUID } from "node:crypto";
import sharp from "sharp";

export const E2E_FIXTURES = {
  superadmin: {
    phone: "+998900000001",
    password: "E2eSuperPass123!",
  },
  shops: [
    {
      slug: "gul-buketi",
      name: "Gul Buketi",
      address: "Toshkent, Chilonzor tumani, Bunyodkor 12",
      orderPhone: "+998901112233",
      owner: {
        phone: "+998900000002",
        fullName: "Dilnoza Karimova",
        password: "E2eOwnerPass123!",
      },
    },
    {
      slug: "atirgul",
      name: "Atirgul",
      address: "Samarqand, Registon ko'chasi 4",
      orderPhone: "+998902223344",
      owner: {
        phone: "+998900000003",
        fullName: "Aziza Yusupova",
        password: "E2eOwnerPass123!",
      },
    },
  ],
  products: {
    "gul-buketi": [
      {
        name: "Qizil atirgullar buketi",
        sellUnit: "BUKET" as const,
        flowerCount: 25,
        priceUzs: 450000n,
        color: "#8f1f3f",
      },
      {
        name: "Oq atirgul (dona)",
        sellUnit: "DONA" as const,
        flowerCount: 1,
        priceUzs: 25000n,
        color: "#f2e9e4",
      },
      {
        name: "Pushti buket",
        sellUnit: "BUKET" as const,
        flowerCount: 15,
        priceUzs: 320000n,
        color: "#d98a9b",
      },
    ],
    atirgul: [
      {
        name: "Lola buketi",
        sellUnit: "BUKET" as const,
        flowerCount: 11,
        priceUzs: 280000n,
        color: "#e0a458",
      },
    ],
  },
} as const;

export async function resetE2eDatabase(
  prisma: import("@/generated/prisma/client").PrismaClient,
) {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "notification_outbox",
      "media_cleanup_queue",
      "audit_logs",
      "order_items",
      "orders",
      "product_images",
      "products",
      "social_links",
      "telegram_link_tokens",
      "telegram_connections",
      "sessions",
      "shop_members",
      "shop_slug_aliases",
      "shops",
      "users"
    RESTART IDENTITY CASCADE
  `);
}

async function seedProductImage(
  prisma: import("@/generated/prisma/client").PrismaClient,
  shopId: string,
  productId: string,
  color: string,
  sortOrder: number,
) {
  const { putObject } = await import("@/lib/storage");
  const bytes = await sharp({
    create: { width: 480, height: 480, channels: 3, background: color },
  })
    .composite([
      {
        input: Buffer.from(
          `<svg width="480" height="480"><circle cx="240" cy="240" r="150" fill="rgba(255,255,255,0.22)"/></svg>`,
        ),
        top: 0,
        left: 0,
      },
    ])
    .webp({ quality: 80 })
    .toBuffer();

  const key = `${shopId}/${randomUUID()}.webp`;
  await putObject(key, new Uint8Array(bytes), "image/webp");
  await prisma.productImage.create({
    data: {
      productId,
      storageKey: key,
      sortOrder,
      mimeType: "image/webp",
      fileSizeBytes: bytes.byteLength,
    },
  });
}

export async function seedE2eFixtures(
  prisma: import("@/generated/prisma/client").PrismaClient,
): Promise<{ shopIds: Record<string, string> }> {
  const { hashPassword } = await import("@/lib/auth/password");

  const superadmin = await prisma.user.create({
    data: {
      fullName: "Platform administrator",
      phoneE164: E2E_FIXTURES.superadmin.phone,
      passwordHash: await hashPassword(E2E_FIXTURES.superadmin.password),
      systemRole: "SUPERADMIN",
    },
    select: { id: true },
  });
  void superadmin;

  const shopIds: Record<string, string> = {};

  for (const fixture of E2E_FIXTURES.shops) {
    const owner = await prisma.user.create({
      data: {
        fullName: fixture.owner.fullName,
        phoneE164: fixture.owner.phone,
        passwordHash: await hashPassword(fixture.owner.password),
        preferredLocale: "UZ_LATN",
      },
      select: { id: true },
    });

    const shop = await prisma.shop.create({
      data: {
        name: fixture.name,
        slug: fixture.slug,
        address: fixture.address,
        orderPhone: fixture.orderPhone,
        status: "ACTIVE",
        members: {
          create: {
            userId: owner.id,
            role: "SHOP_OWNER",
            isActive: true,
          },
        },
      },
      select: { id: true },
    });
    shopIds[fixture.slug] = shop.id;

    const products =
      E2E_FIXTURES.products[fixture.slug as keyof typeof E2E_FIXTURES.products] ?? [];
    for (const product of products) {
      const created = await prisma.product.create({
        data: {
          shopId: shop.id,
          name: product.name,
          sellUnit: product.sellUnit,
          flowerCount: product.flowerCount,
          priceUzs: product.priceUzs,
        },
        select: { id: true },
      });
      await seedProductImage(prisma, shop.id, created.id, product.color, 0);
    }
  }

  const firstShopId = shopIds["gul-buketi"];
  if (firstShopId) {
    await prisma.socialLink.createMany({
      data: [
        {
          shopId: firstShopId,
          platform: "INSTAGRAM",
          url: "https://instagram.com/gulbuketi",
        },
        { shopId: firstShopId, platform: "TELEGRAM", url: "https://t.me/gulbuketi" },
      ],
    });
    // Legacy alias used by the redirect test.
    await prisma.shopSlugAlias.create({
      data: { shopId: firstShopId, slug: "eski-gul" },
    });
  }

  return { shopIds };
}
