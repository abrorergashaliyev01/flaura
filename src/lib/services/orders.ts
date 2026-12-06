import type { Prisma, SellUnit } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { AUDIT, audit } from "@/lib/audit";
import { normalizeUzPhone } from "@/lib/phone";
import { lineTotal, orderTotal } from "@/lib/money";

export type OrderItemInput = { productId: string; quantity: number };

export type CreateOrderInput = {
  shopId: string;
  customerName: string;
  customerPhone: string;
  items: OrderItemInput[];
  idempotencyKey: string;
  requestId?: string;
};

export type OrderItemDto = {
  id: string;
  productId: string | null;
  productNameSnapshot: string;
  sellUnitSnapshot: SellUnit;
  flowerCountSnapshot: number;
  unitPriceUzs: bigint;
  quantity: number;
  lineTotalUzs: bigint;
  sortOrder: number;
};

export type OrderDto = {
  id: string;
  orderNumber: number;
  customerName: string;
  customerPhone: string;
  totalUzs: bigint;
  createdAt: Date;
  items: OrderItemDto[];
};

const MAX_ORDER_TOTAL = 1_000_000_000_000n;
const MAX_LINE_QUANTITY = 999;

/**
 * Next order number for a shop. The caller must hold the per-shop advisory lock
 * (`pg_advisory_xact_lock`) so two concurrent checkouts cannot read the same
 * maximum; the unique `(shop_id, order_number)` index is the final guard.
 */
async function nextOrderNumber(
  tx: Prisma.TransactionClient,
  shopId: string,
): Promise<number> {
  const last = await tx.order.aggregate({
    where: { shopId },
    _max: { orderNumber: true },
  });
  return (last._max.orderNumber ?? 0) + 1;
}

function normalizeItems(items: OrderItemInput[]): Map<string, number> {
  const quantities = new Map<string, number>();
  for (const item of items) {
    const next = (quantities.get(item.productId) ?? 0) + item.quantity;
    if (next > MAX_LINE_QUANTITY)
      throw new AppError("validation.quantityInvalid", "quantity");
    quantities.set(item.productId, next);
  }
  return quantities;
}

/**
 * Creates an order inside a transaction with immutable product snapshots and
 * per-owner outbox rows. Client-supplied prices/totals are never accepted.
 */
export async function createOrder(input: CreateOrderInput): Promise<OrderDto> {
  const customerPhone = normalizeUzPhone(input.customerPhone);
  if (!customerPhone) throw new AppError("validation.invalidPhone", "customerPhone");

  const customerName = input.customerName.trim();
  if (customerName.length < 2 || customerName.length > 160) {
    throw new AppError("validation.nameLength", "customerName");
  }

  const quantities = normalizeItems(input.items);
  if (quantities.size === 0) throw new AppError("validation.quantityInvalid", "items");

  // Fast idempotent replay before opening a transaction.
  const replay = await prisma.order.findUnique({
    where: {
      shopId_idempotencyKey: {
        shopId: input.shopId,
        idempotencyKey: input.idempotencyKey,
      },
    },
    include: { items: { orderBy: { sortOrder: "asc" } } },
  });
  if (replay) return replay;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const shop = await tx.shop.findUnique({
          where: { id: input.shopId },
          select: { id: true, name: true, status: true },
        });
        if (!shop || shop.status !== "ACTIVE") throw new AppError("errors.notFoundTitle");

        // Serialize per-shop numbering for this transaction. The lock is
        // released automatically on commit/rollback.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.shopId}, 0))`;

        const existing = await tx.order.findUnique({
          where: {
            shopId_idempotencyKey: {
              shopId: input.shopId,
              idempotencyKey: input.idempotencyKey,
            },
          },
          include: { items: { orderBy: { sortOrder: "asc" } } },
        });
        if (existing) return existing;

        const productIds = [...quantities.keys()];
        const products = await tx.product.findMany({
          where: { shopId: input.shopId, id: { in: productIds } },
          select: {
            id: true,
            name: true,
            sellUnit: true,
            flowerCount: true,
            priceUzs: true,
          },
        });

        if (products.length !== productIds.length) {
          // Do not reveal whether the product exists in another shop.
          throw new AppError("errors.notFoundTitle");
        }

        const byId = new Map(products.map((product) => [product.id, product]));
        const orderedItems = productIds.map((productId, index) => {
          const product = byId.get(productId);
          const quantity = quantities.get(productId);
          if (!product || !quantity) throw new AppError("errors.notFoundTitle");
          return {
            productId: product.id,
            productNameSnapshot: product.name,
            sellUnitSnapshot: product.sellUnit,
            flowerCountSnapshot: product.flowerCount,
            unitPriceUzs: product.priceUzs,
            quantity,
            lineTotalUzs: lineTotal({ unitPriceUzs: product.priceUzs, quantity }),
            sortOrder: index,
          };
        });

        const total = orderTotal(
          orderedItems.map((item) => ({
            unitPriceUzs: item.unitPriceUzs,
            quantity: item.quantity,
          })),
        );
        if (total <= 0n || total > MAX_ORDER_TOTAL) throw new AppError("errors.generic");

        const order = await tx.order.create({
          data: {
            shopId: input.shopId,
            orderNumber: await nextOrderNumber(tx, input.shopId),
            customerName,
            customerPhone,
            totalUzs: total,
            idempotencyKey: input.idempotencyKey,
            items: { create: orderedItems },
          },
          include: { items: { orderBy: { sortOrder: "asc" } } },
        });

        const recipients = await tx.shopMember.findMany({
          where: {
            shopId: input.shopId,
            isActive: true,
            role: "SHOP_OWNER",
            user: { isActive: true, telegramConnection: { isNot: null } },
          },
          select: {
            userId: true,
            user: {
              select: {
                telegramConnection: { select: { telegramChatId: true } },
              },
            },
          },
        });

        if (recipients.length > 0) {
          await tx.notificationOutbox.createMany({
            data: recipients
              .filter((member) => member.user.telegramConnection)
              .map((member) => ({
                orderId: order.id,
                userId: member.userId,
                telegramChatId: member.user.telegramConnection!.telegramChatId,
              })),
            skipDuplicates: true,
          });
        }

        await audit(tx, {
          action: AUDIT.ORDER_CREATE,
          entityType: "order",
          entityId: order.id,
          shopId: input.shopId,
          requestId: input.requestId ?? null,
          metadata: {
            orderNumber: order.orderNumber,
            itemCount: orderedItems.length,
            totalUzs: total.toString(),
            outboxCount: recipients.length,
          },
        });

        return order;
      });
    } catch (error) {
      if (isUniqueViolation(error, "idempotency_key")) {
        const existing = await prisma.order.findUnique({
          where: {
            shopId_idempotencyKey: {
              shopId: input.shopId,
              idempotencyKey: input.idempotencyKey,
            },
          },
          include: { items: { orderBy: { sortOrder: "asc" } } },
        });
        if (existing) return existing;
      }
      if (isUniqueViolation(error, "order_number")) continue;
      throw error;
    }
  }

  throw new AppError("errors.generic");
}

function isUniqueViolation(error: unknown, field: string): boolean {
  if (!error || typeof error !== "object") return false;
  if ((error as { code?: string }).code !== "P2002") return false;
  const target = (error as { meta?: { target?: unknown } }).meta?.target;
  if (typeof target === "string") return target.includes(field);
  if (Array.isArray(target)) return target.some((entry) => String(entry).includes(field));
  return false;
}

export async function listOrders(
  shopId: string,
  options: { cursor?: string; take?: number } = {},
): Promise<{ items: OrderDto[]; nextCursor: string | null }> {
  const take = Math.min(50, Math.max(1, options.take ?? 20));

  if (options.cursor) {
    const cursorValid = await prisma.order.findFirst({
      where: { id: options.cursor, shopId },
      select: { id: true },
    });
    if (!cursorValid) options = { ...options, cursor: undefined };
  }

  const rows = await prisma.order.findMany({
    where: { shopId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
    include: {
      items: { orderBy: { sortOrder: "asc" } },
    },
  });

  const items = rows.slice(0, take);
  return {
    items,
    nextCursor: rows.length > take ? items[items.length - 1].id : null,
  };
}

export async function getOrder(
  shopId: string,
  orderId: string,
): Promise<OrderDto | null> {
  return prisma.order.findFirst({
    where: { id: orderId, shopId },
    include: { items: { orderBy: { sortOrder: "asc" } } },
  });
}

export type OrderItemDetailDto = {
  orderId: string;
  orderNumber: number;
  createdAt: Date;
  item: OrderItemDto;
  /** Live product data; `null` when the product was deleted after ordering. */
  product: {
    id: string;
    description: string | null;
    images: { id: string; storageKey: string }[];
  } | null;
};

/**
 * A single line of an order, scoped to the shop. Snapshot fields describe what
 * the customer actually ordered; the optional product adds the current gallery
 * and description for the read-only view page.
 */
export async function getOrderItem(
  shopId: string,
  orderId: string,
  itemId: string,
): Promise<OrderItemDetailDto | null> {
  const row = await prisma.order.findFirst({
    where: { id: orderId, shopId },
    select: {
      id: true,
      orderNumber: true,
      createdAt: true,
      items: {
        where: { id: itemId },
        select: {
          id: true,
          productId: true,
          productNameSnapshot: true,
          sellUnitSnapshot: true,
          flowerCountSnapshot: true,
          unitPriceUzs: true,
          quantity: true,
          lineTotalUzs: true,
          sortOrder: true,
          product: {
            select: {
              id: true,
              description: true,
              images: {
                orderBy: { sortOrder: "asc" },
                select: { id: true, storageKey: true },
              },
            },
          },
        },
      },
    },
  });

  const item = row?.items[0];
  if (!row || !item) return null;

  const { product, ...snapshot } = item;
  return {
    orderId: row.id,
    orderNumber: row.orderNumber,
    createdAt: row.createdAt,
    item: snapshot,
    product,
  };
}

export async function countOrders(shopId: string): Promise<number> {
  return prisma.order.count({ where: { shopId } });
}

/** Superadmin-only historical view for an archived (or active) shop. */
export async function getShopHistory(shopId: string): Promise<{
  products: {
    id: string;
    name: string;
    priceUzs: bigint;
    sellUnit: SellUnit;
    createdAt: Date;
  }[];
  orders: {
    id: string;
    orderNumber: number;
    customerName: string;
    totalUzs: bigint;
    createdAt: Date;
    itemCount: number;
  }[];
  counts: { products: number; orders: number };
}> {
  const [products, orders, productCount, orderCount] = await Promise.all([
    prisma.product.findMany({
      where: { shopId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, name: true, priceUzs: true, sellUnit: true, createdAt: true },
    }),
    prisma.order.findMany({
      where: { shopId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        totalUzs: true,
        createdAt: true,
        _count: { select: { items: true } },
      },
    }),
    prisma.product.count({ where: { shopId } }),
    prisma.order.count({ where: { shopId } }),
  ]);

  return {
    products,
    orders: orders.map(({ _count, ...order }) => ({ ...order, itemCount: _count.items })),
    counts: { products: productCount, orders: orderCount },
  };
}

export type { Prisma };
