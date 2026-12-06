import "../scripts/env-bootstrap";

import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { putObject } from "@/lib/storage";

/**
 * Development/demo seed. Idempotent: safe to run repeatedly.
 *
 *   npm run db:seed
 *
 * Creates a superadmin, two active shops with owners, a small catalogue with
 * generated placeholder images, social links and one sample order. Credentials
 * can be overridden with SEED_ADMIN_PHONE / SEED_ADMIN_PASSWORD and
 * SEED_OWNER_PASSWORD. Never run this against production.
 */

const ADMIN = {
  fullName: "Platform administrator",
  phone: process.env.SEED_ADMIN_PHONE?.trim() || "+998901234567",
  password: process.env.SEED_ADMIN_PASSWORD || "Admin12345!",
};

const OWNER_PASSWORD = process.env.SEED_OWNER_PASSWORD || "Owner12345!";

const SHOPS = [
  {
    slug: "gul-buketi",
    name: "Gul Buketi",
    address: "Toshkent, Chilonzor tumani, Bunyodkor 12",
    orderPhone: "+998901112233",
    owner: { phone: "+998901112233", fullName: "Dilnoza Karimova" },
    social: [
      { platform: "INSTAGRAM" as const, url: "https://instagram.com/gulbuketi" },
      { platform: "TELEGRAM" as const, url: "https://t.me/gulbuketi" },
    ],
    products: [
      {
        name: "Qizil atirgullar buketi",
        description:
          "25 ta qizil atirgul, oq eucalyptus va atlas lenta bilan bezatilgan. Toshkent bo'ylab 2 soat ichida yetkazib beriladi.",
        sellUnit: "BUKET" as const,
        flowerCount: 25,
        priceUzs: 450000n,
        color: "#8f1f3f",
      },
      {
        name: "Oq atirgul (dona)",
        description:
          "Yangi uzilgan oq atirgul. Yakka holda ham, tayyor buketga qo'shish uchun ham mos.",
        sellUnit: "DONA" as const,
        flowerCount: 1,
        priceUzs: 25000n,
        color: "#f2e9e4",
      },
      {
        name: "Pushti buket",
        description:
          "15 ta pushti atirgul va mavsumiy gullardan tuzilgan yumshoq ohangdagi buket.",
        sellUnit: "BUKET" as const,
        flowerCount: 15,
        priceUzs: 320000n,
        color: "#d98a9b",
      },
    ],
  },
  {
    slug: "atirgul",
    name: "Atirgul",
    address: "Samarqand, Registon ko'chasi 4",
    orderPhone: "+998902223344",
    owner: { phone: "+998902223344", fullName: "Aziza Yusupova" },
    social: [{ platform: "TELEGRAM" as const, url: "https://t.me/atirgul" }],
    products: [
      {
        name: "Lola buketi",
        description: "11 ta mavsumiy lola. Bahorgi kayfiyat uchun yorqin va sodda buket.",
        sellUnit: "BUKET" as const,
        flowerCount: 11,
        priceUzs: 280000n,
        color: "#e0a458",
      },
    ],
  },
];

async function addImage(shopId: string, productId: string, color: string) {
  const bytes = await sharp({
    create: { width: 960, height: 960, channels: 3, background: color },
  })
    .composite([
      {
        input: Buffer.from(
          `<svg width="960" height="960">
             <circle cx="480" cy="480" r="300" fill="rgba(255,255,255,0.20)"/>
             <circle cx="480" cy="480" r="190" fill="rgba(255,255,255,0.16)"/>
           </svg>`,
        ),
        top: 0,
        left: 0,
      },
    ])
    .webp({ quality: 82 })
    .toBuffer();

  const key = `${shopId}/${randomUUID()}.webp`;
  await putObject(key, new Uint8Array(bytes), "image/webp");
  await prisma.productImage.create({
    data: {
      productId,
      storageKey: key,
      sortOrder: 0,
      mimeType: "image/webp",
      fileSizeBytes: bytes.byteLength,
    },
  });
}

async function main() {
  const admin = await prisma.user.upsert({
    where: { phoneE164: ADMIN.phone },
    update: { systemRole: "SUPERADMIN", isActive: true },
    create: {
      fullName: ADMIN.fullName,
      phoneE164: ADMIN.phone,
      passwordHash: await hashPassword(ADMIN.password),
      systemRole: "SUPERADMIN",
    },
    select: { id: true },
  });

  const firstOrder = await prisma.order.findFirst({ select: { id: true } });

  for (const fixture of SHOPS) {
    const owner = await prisma.user.upsert({
      where: { phoneE164: fixture.owner.phone },
      update: { fullName: fixture.owner.fullName, isActive: true },
      create: {
        fullName: fixture.owner.fullName,
        phoneE164: fixture.owner.phone,
        passwordHash: await hashPassword(OWNER_PASSWORD),
        preferredLocale: "UZ_LATN",
      },
      select: { id: true },
    });

    const shop = await prisma.shop.upsert({
      where: { slug: fixture.slug },
      update: {
        name: fixture.name,
        address: fixture.address,
        orderPhone: fixture.orderPhone,
        status: "ACTIVE",
        archivedAt: null,
      },
      create: {
        name: fixture.name,
        slug: fixture.slug,
        address: fixture.address,
        orderPhone: fixture.orderPhone,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    await prisma.shopMember.upsert({
      where: { shopId_userId: { shopId: shop.id, userId: owner.id } },
      update: { isActive: true, role: "SHOP_OWNER" },
      create: {
        shopId: shop.id,
        userId: owner.id,
        role: "SHOP_OWNER",
        isActive: true,
        createdByUserId: admin.id,
      },
    });

    for (const social of fixture.social) {
      await prisma.socialLink.upsert({
        where: { shopId_platform: { shopId: shop.id, platform: social.platform } },
        update: { url: social.url },
        create: { shopId: shop.id, platform: social.platform, url: social.url },
      });
    }

    for (const product of fixture.products) {
      const existing = await prisma.product.findFirst({
        where: { shopId: shop.id, name: product.name },
        select: { id: true, description: true, images: { select: { id: true } } },
      });

      const productId =
        existing?.id ??
        (
          await prisma.product.create({
            data: {
              shopId: shop.id,
              name: product.name,
              description: product.description,
              sellUnit: product.sellUnit,
              flowerCount: product.flowerCount,
              priceUzs: product.priceUzs,
            },
            select: { id: true },
          })
        ).id;

      // Demo descriptions fill in once; owner edits are never overwritten.
      if (existing && !existing.description) {
        await prisma.product.update({
          where: { id: existing.id },
          data: { description: product.description },
        });
      }

      const hasImage = existing ? existing.images.length > 0 : false;
      if (!hasImage) await addImage(shop.id, productId, product.color);
    }
  }

  // One sample order so the dashboard is not empty on a fresh install.
  if (!firstOrder) {
    const shop = await prisma.shop.findUnique({
      where: { slug: "gul-buketi" },
      select: { id: true },
    });
    const product = shop
      ? await prisma.product.findFirst({
          where: { shopId: shop.id },
          orderBy: { priceUzs: "desc" },
          select: {
            id: true,
            name: true,
            sellUnit: true,
            flowerCount: true,
            priceUzs: true,
          },
        })
      : null;

    if (shop && product) {
      const quantity = 2;
      const total = product.priceUzs * BigInt(quantity);
      await prisma.order.create({
        data: {
          shopId: shop.id,
          orderNumber: 1,
          customerName: "Demo mijoz",
          customerPhone: "+998935554433",
          totalUzs: total,
          idempotencyKey: `seed-order-${randomUUID()}`,
          items: {
            create: {
              productId: product.id,
              productNameSnapshot: product.name,
              sellUnitSnapshot: product.sellUnit,
              flowerCountSnapshot: product.flowerCount,
              unitPriceUzs: product.priceUzs,
              quantity,
              lineTotalUzs: total,
              sortOrder: 0,
            },
          },
        },
      });
    }
  }

  console.log("Demo data ready.\n");
  console.log(`  Superadmin  ${ADMIN.phone} / ${ADMIN.password}`);
  for (const shop of SHOPS) {
    console.log(`  ${shop.name.padEnd(11)} ${shop.owner.phone} / ${OWNER_PASSWORD}`);
    console.log(`              http://${shop.slug}.localhost:3000`);
  }
  console.log("\nChange these credentials before using real data.");
}

await main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
