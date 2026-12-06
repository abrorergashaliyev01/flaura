import type { Prisma, SellUnit } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { AUDIT, audit } from "@/lib/audit";
import { discardUploads, processImageUpload, type ProcessedImage } from "@/lib/images";

const PAGE_SIZE = 12;
const STOREFRONT_PAGE_SIZE = 16;
const MAX_IMAGES = 3;

export type ProductSort = "newest" | "price_asc" | "price_desc";

export type ProductQuery = {
  q?: string;
  sort?: ProductSort;
  minPrice?: bigint;
  maxPrice?: bigint;
  page?: number;
  pageSize?: number;
};

export type ProductInput = {
  name: string;
  description: string | null;
  sellUnit: SellUnit;
  flowerCount: number;
  priceUzs: bigint;
};

export type ProductImageDto = {
  id: string;
  storageKey: string;
  sortOrder: number;
};

export type ProductDto = {
  id: string;
  name: string;
  description: string | null;
  sellUnit: SellUnit;
  flowerCount: number;
  priceUzs: bigint;
  createdAt: Date;
  images: ProductImageDto[];
};

function orderByFor(
  sort: ProductSort | undefined,
): Prisma.ProductOrderByWithRelationInput[] {
  if (sort === "price_asc") return [{ priceUzs: "asc" }, { id: "asc" }];
  if (sort === "price_desc") return [{ priceUzs: "desc" }, { id: "desc" }];
  return [{ createdAt: "desc" }, { id: "desc" }];
}

export async function listProducts(
  shopId: string,
  query: ProductQuery,
): Promise<{ items: ProductDto[]; total: number; page: number; pageCount: number }> {
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const pageSize = Math.min(
    STOREFRONT_PAGE_SIZE,
    Math.max(1, query.pageSize ?? PAGE_SIZE),
  );
  const q = query.q?.trim() ?? "";

  const where: Prisma.ProductWhereInput = {
    shopId,
    ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
    ...((query.minPrice !== undefined || query.maxPrice !== undefined) && {
      priceUzs: {
        ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
        ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
      },
    }),
  };

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: orderByFor(query.sort),
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        name: true,
        description: true,
        sellUnit: true,
        flowerCount: true,
        priceUzs: true,
        createdAt: true,
        images: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, storageKey: true, sortOrder: true },
        },
      },
    }),
    prisma.product.count({ where }),
  ]);

  return {
    items,
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** Total number of products in a shop, ignoring catalogue filters. */
export async function countProducts(shopId: string): Promise<number> {
  return prisma.product.count({ where: { shopId } });
}

export async function getProduct(
  shopId: string,
  productId: string,
): Promise<ProductDto | null> {
  return prisma.product.findFirst({
    where: { id: productId, shopId },
    select: {
      id: true,
      name: true,
      description: true,
      sellUnit: true,
      flowerCount: true,
      priceUzs: true,
      createdAt: true,
      images: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, storageKey: true, sortOrder: true },
      },
    },
  });
}

const MAX_CART_LOOKUP = 50;

/**
 * Resolve cart product ids for the current shop. Unknown/foreign ids are
 * silently dropped, so a tampered localStorage cart can never read another
 * tenant's catalogue. Prices are always the current server prices.
 */
export async function getProductsByIds(
  shopId: string,
  ids: string[],
): Promise<ProductDto[]> {
  const unique = [...new Set(ids)]
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id))
    .slice(0, MAX_CART_LOOKUP);
  if (unique.length === 0) return [];

  const rows = await prisma.product.findMany({
    where: { shopId, id: { in: unique } },
    select: {
      id: true,
      name: true,
      description: true,
      sellUnit: true,
      flowerCount: true,
      priceUzs: true,
      createdAt: true,
      images: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, storageKey: true, sortOrder: true },
      },
    },
  });

  const byId = new Map(rows.map((row) => [row.id, row]));
  return unique
    .map((id) => byId.get(id))
    .filter((row): row is ProductDto => Boolean(row));
}

function countRealFiles(files: File[]): File[] {
  return files.filter((file) => file && typeof file.size === "number" && file.size > 0);
}

export async function createProduct(
  shopId: string,
  input: ProductInput,
  files: File[],
  actorUserId: string,
): Promise<string> {
  const uploadFiles = countRealFiles(files);
  if (uploadFiles.length < 1) throw new AppError("validation.imagesMin", "images");
  if (uploadFiles.length > MAX_IMAGES)
    throw new AppError("validation.imagesMax", "images");

  const processed: ProcessedImage[] = [];
  try {
    for (const file of uploadFiles) {
      processed.push(await processImageUpload(file, shopId));
    }
  } catch (error) {
    await discardUploads(processed.map((image) => image.key));
    throw error;
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          shopId,
          name: input.name,
          description: input.description,
          sellUnit: input.sellUnit,
          flowerCount: input.flowerCount,
          priceUzs: input.priceUzs,
          images: {
            create: processed.map((image, index) => ({
              storageKey: image.key,
              sortOrder: index,
              mimeType: image.mimeType,
              fileSizeBytes: image.size,
            })),
          },
        },
        select: { id: true },
      });

      await audit(tx, {
        action: AUDIT.PRODUCT_CREATE,
        entityType: "product",
        entityId: product.id,
        actorUserId,
        shopId,
        metadata: {
          sellUnit: input.sellUnit,
          flowerCount: input.flowerCount,
          priceUzs: input.priceUzs.toString(),
          imageCount: processed.length,
        },
      });

      return product.id;
    });
  } catch (error) {
    await discardUploads(processed.map((image) => image.key));
    throw error;
  }
}

async function enqueueCleanup(tx: Prisma.TransactionClient, keys: string[]) {
  if (keys.length === 0) return;
  await tx.mediaCleanupQueue.createMany({
    data: keys.map((storageKey) => ({ storageKey })),
    skipDuplicates: true,
  });
}

export async function updateProduct(
  shopId: string,
  productId: string,
  input: ProductInput,
  files: File[],
  keepImageIds: string[],
  actorUserId: string,
): Promise<void> {
  const existing = await prisma.product.findFirst({
    where: { id: productId, shopId },
    select: {
      id: true,
      images: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, storageKey: true, mimeType: true, fileSizeBytes: true },
      },
    },
  });
  if (!existing) throw new AppError("errors.notFoundTitle");

  const keepSet = new Set(keepImageIds);
  const kept = existing.images.filter((image) => keepSet.has(image.id));
  if (keepSet.size !== kept.length) throw new AppError("validation.generic", "images");

  const uploadFiles = countRealFiles(files);
  const finalCount = kept.length + uploadFiles.length;
  if (finalCount < 1) throw new AppError("validation.imagesMin", "images");
  if (finalCount > MAX_IMAGES) throw new AppError("validation.imagesMax", "images");

  const processed: ProcessedImage[] = [];
  try {
    for (const file of uploadFiles) {
      processed.push(await processImageUpload(file, shopId));
    }
  } catch (error) {
    await discardUploads(processed.map((image) => image.key));
    throw error;
  }

  const removedKeys = existing.images
    .filter((image) => !keepSet.has(image.id))
    .map((image) => image.storageKey);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: productId },
        data: {
          name: input.name,
          description: input.description,
          sellUnit: input.sellUnit,
          flowerCount: input.flowerCount,
          priceUzs: input.priceUzs,
        },
      });

      // Rebuild rows so (product_id, sort_order) stays unique while reordering.
      await tx.productImage.deleteMany({ where: { productId } });
      await tx.productImage.createMany({
        data: [
          ...kept.map((image, index) => ({
            productId,
            storageKey: image.storageKey,
            sortOrder: index,
            mimeType: image.mimeType,
            fileSizeBytes: image.fileSizeBytes,
          })),
          ...processed.map((image, index) => ({
            productId,
            storageKey: image.key,
            sortOrder: kept.length + index,
            mimeType: image.mimeType,
            fileSizeBytes: image.size,
          })),
        ],
      });

      await enqueueCleanup(tx, removedKeys);

      await audit(tx, {
        action: AUDIT.PRODUCT_UPDATE,
        entityType: "product",
        entityId: productId,
        actorUserId,
        shopId,
        metadata: {
          priceUzs: input.priceUzs.toString(),
          imageCount: finalCount,
          removedImages: removedKeys.length,
        },
      });
    });
  } catch (error) {
    await discardUploads(processed.map((image) => image.key));
    throw error;
  }
}

export async function deleteProduct(
  shopId: string,
  productId: string,
  actorUserId: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({
      where: { id: productId, shopId },
      select: {
        id: true,
        name: true,
        images: { select: { storageKey: true } },
      },
    });
    if (!product) throw new AppError("errors.notFoundTitle");

    await tx.product.delete({ where: { id: productId } });
    await enqueueCleanup(
      tx,
      product.images.map((image) => image.storageKey),
    );

    await audit(tx, {
      action: AUDIT.PRODUCT_DELETE,
      entityType: "product",
      entityId: productId,
      actorUserId,
      shopId,
      metadata: { imageCount: product.images.length, productName: product.name },
    });
  });
}
