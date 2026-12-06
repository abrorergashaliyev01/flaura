import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { prisma } from "@/lib/db";

export const db = prisma;

const TABLES = `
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
`;

export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${TABLES} RESTART IDENTITY CASCADE`);
}

let phoneCounter = 100000000;

/** Unique, valid Uzbek mobile number for each fixture. */
export function nextPhone(): string {
  phoneCounter += 1;
  return `+99890${String(phoneCounter).slice(-7)}`;
}

export async function createUser(
  options: { fullName?: string; phone?: string; systemRole?: "SUPERADMIN" | "NONE" } = {},
) {
  const { hashPassword } = await import("@/lib/auth/password");
  return prisma.user.create({
    data: {
      fullName: options.fullName ?? "Test Owner",
      phoneE164: options.phone ?? nextPhone(),
      passwordHash: await hashPassword("TestPassword123!"),
      systemRole: options.systemRole ?? "NONE",
    },
  });
}

export async function createShopWithOwner(
  options: {
    name?: string;
    slug?: string;
    ownerId?: string;
    status?: "ACTIVE" | "ARCHIVED";
    orderPhone?: string;
  } = {},
) {
  const owner = options.ownerId
    ? { id: options.ownerId }
    : await createUser({ fullName: "Shop Owner" });
  const suffix = randomUUID().slice(0, 8);
  const shop = await prisma.shop.create({
    data: {
      name: options.name ?? `Test Shop ${suffix}`,
      slug: options.slug ?? `test-shop-${suffix}`,
      address: "Toshkent, Test ko'chasi 1",
      orderPhone: options.orderPhone ?? "+998901234567",
      status: options.status ?? "ACTIVE",
      members: {
        create: { userId: owner.id, role: "SHOP_OWNER", isActive: true },
      },
    },
  });
  return { shop, owner };
}

export async function createProduct(
  shopId: string,
  options: {
    name?: string;
    sellUnit?: "BUKET" | "DONA";
    flowerCount?: number;
    priceUzs?: bigint;
    withImage?: boolean;
  } = {},
) {
  const product = await prisma.product.create({
    data: {
      shopId,
      name: options.name ?? "Test buket",
      sellUnit: options.sellUnit ?? "BUKET",
      flowerCount: options.flowerCount ?? 15,
      priceUzs: options.priceUzs ?? 250_000n,
    },
  });
  if (options.withImage !== false) {
    const image = await makeImageFile();
    const { putObject } = await import("@/lib/storage");
    const bytes = new Uint8Array(await image.arrayBuffer());
    const key = `${shopId}/${randomUUID()}.webp`;
    await putObject(key, bytes, "image/webp");
    await prisma.productImage.create({
      data: {
        productId: product.id,
        storageKey: key,
        sortOrder: 0,
        mimeType: "image/webp",
        fileSizeBytes: bytes.byteLength,
      },
    });
  }
  return product;
}

export async function makeImageFile(
  format: "png" | "webp" = "png",
  color = "#a83a52",
): Promise<File> {
  const pipeline = sharp({
    create: { width: 320, height: 320, channels: 3, background: color },
  });
  const buffer =
    format === "png" ? await pipeline.png().toBuffer() : await pipeline.webp().toBuffer();
  return new File([new Uint8Array(buffer)], `fixture.${format}`, {
    type: format === "png" ? "image/png" : "image/webp",
  });
}
