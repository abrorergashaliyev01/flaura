import { beforeEach, describe, expect, it } from "vitest";
import {
  db,
  createProduct,
  createShopWithOwner,
  createUser,
  resetDatabase,
} from "../helpers/db";
import {
  createOrder,
  getOrder,
  getOrderItem,
  listOrders,
  countOrders,
  getShopHistory,
} from "@/lib/services/orders";
import { archiveShop } from "@/lib/services/shops";

let shopId: string;
let productA: { id: string; priceUzs: bigint; name: string };
let productB: { id: string; priceUzs: bigint; name: string };

beforeEach(async () => {
  await resetDatabase();
  const { shop } = await createShopWithOwner();
  shopId = shop.id;
  productA = await createProduct(shopId, {
    name: "Qizil buket",
    priceUzs: 450_000n,
    flowerCount: 25,
  });
  productB = await createProduct(shopId, {
    name: "Oq atirgul",
    sellUnit: "DONA",
    priceUzs: 25_000n,
    flowerCount: 1,
  });
});

async function placeOrder(
  overrides: Partial<Parameters<typeof createOrder>[0]> = {},
  key = `order-${Math.random().toString(36).slice(2)}`,
) {
  return createOrder({
    shopId,
    customerName: "Ali Valiyev",
    customerPhone: "90 111 22 33",
    items: [
      { productId: productA.id, quantity: 2 },
      { productId: productB.id, quantity: 3 },
    ],
    idempotencyKey: key,
    ...overrides,
  });
}

describe("order creation", () => {
  it("recomputes server prices and stores immutable snapshots", async () => {
    const order = await placeOrder();
    expect(order.customerPhone).toBe("+998901112233");
    expect(order.totalUzs).toBe(450_000n * 2n + 25_000n * 3n);
    expect(order.items).toHaveLength(2);
    expect(order.items[0]).toMatchObject({
      productNameSnapshot: "Qizil buket",
      sellUnitSnapshot: "BUKET",
      flowerCountSnapshot: 25,
      unitPriceUzs: 450_000n,
      quantity: 2,
      lineTotalUzs: 900_000n,
      sortOrder: 0,
    });
    expect(order.items[1]).toMatchObject({
      productNameSnapshot: "Oq atirgul",
      sellUnitSnapshot: "DONA",
      flowerCountSnapshot: 1,
      lineTotalUzs: 75_000n,
      sortOrder: 1,
    });
  });

  it("numbers orders per shop starting from 1", async () => {
    const first = await placeOrder({}, "numbering-key-1");
    const second = await placeOrder({}, "numbering-key-2");
    expect([first.orderNumber, second.orderNumber]).toEqual([1, 2]);

    const other = await createShopWithOwner({ name: "Boshqa hisob" });
    const foreignProduct = await createProduct(other.shop.id);
    const otherOrder = await createOrder({
      shopId: other.shop.id,
      customerName: "Boshqa mijoz",
      customerPhone: "+998901112233",
      items: [{ productId: foreignProduct.id, quantity: 1 }],
      idempotencyKey: "other-shop-numbering-1",
    });
    expect(otherOrder.orderNumber).toBe(1);
  });

  it("keeps numbers unique when orders are created concurrently", async () => {
    const orders = await Promise.all(
      Array.from({ length: 5 }, (_, index) =>
        placeOrder({}, `concurrent-number-key-${index}`),
      ),
    );
    expect(orders.map((order) => order.orderNumber).sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5,
    ]);
    expect(await countOrders(shopId)).toBe(5);
  });

  it("returns an order item only inside its own shop", async () => {
    const order = await placeOrder();
    const item = order.items[0];

    const detail = await getOrderItem(shopId, order.id, item.id);
    expect(detail?.orderNumber).toBe(order.orderNumber);
    expect(detail?.item.productNameSnapshot).toBe(item.productNameSnapshot);
    expect(detail?.product?.id).toBe(item.productId);

    const other = await createShopWithOwner({ name: "Boshqa hisob" });
    expect(await getOrderItem(other.shop.id, order.id, item.id)).toBeNull();
    expect(
      await getOrderItem(shopId, order.id, "00000000-0000-4000-8000-000000000000"),
    ).toBeNull();
  });

  it("ignores any client-supplied price fields", async () => {
    const order = await createOrder({
      shopId,
      customerName: "Ali Valiyev",
      customerPhone: "+998901112233",
      items: [{ productId: productA.id, quantity: 1 }],
      idempotencyKey: "client-price-test",
      // Deliberate garbage that the service must not read.
      ...({ priceUzs: 1n, totalUzs: 1n } as object),
    } as Parameters<typeof createOrder>[0]);
    expect(order.totalUzs).toBe(450_000n);
  });

  it("is idempotent per shop and key", async () => {
    const first = await placeOrder({}, "same-key-12345678");
    const second = await placeOrder({}, "same-key-12345678");
    expect(second.id).toBe(first.id);
    expect(await countOrders(shopId)).toBe(1);

    const otherShop = await createShopWithOwner({ name: "Boshqa do'kon" });
    const foreignProduct = await createProduct(otherShop.shop.id);
    const other = await createOrder({
      shopId: otherShop.shop.id,
      customerName: "Boshqa mijoz",
      customerPhone: "+998901112233",
      items: [{ productId: foreignProduct.id, quantity: 1 }],
      idempotencyKey: "same-key-12345678",
    });
    expect(other.id).not.toBe(first.id);
  });

  it("aggregates duplicate lines and normalizes quantities", async () => {
    const order = await createOrder({
      shopId,
      customerName: "Ali Valiyev",
      customerPhone: "+998901112233",
      items: [
        { productId: productA.id, quantity: 1 },
        { productId: productA.id, quantity: 2 },
      ],
      idempotencyKey: "aggregate-key-1",
    });
    expect(order.items).toHaveLength(1);
    expect(order.items[0].quantity).toBe(3);
    expect(order.totalUzs).toBe(1_350_000n);
  });

  it("rejects foreign products without leaking their existence", async () => {
    const other = await createShopWithOwner({ name: "Begona" });
    const foreign = await createProduct(other.shop.id);

    await expect(
      placeOrder(
        { items: [{ productId: foreign.id, quantity: 1 }] },
        "foreign-product-key",
      ),
    ).rejects.toMatchObject({ code: "errors.notFoundTitle" });
    expect(await countOrders(shopId)).toBe(0);
  });

  it("rejects archived shops, empty carts and invalid customer data", async () => {
    await archiveShop(shopId, (await createUser({ systemRole: "SUPERADMIN" })).id);
    await expect(placeOrder()).rejects.toMatchObject({ code: "errors.notFoundTitle" });

    const active = await createShopWithOwner({ name: "Faol" });
    await expect(
      createOrder({
        shopId: active.shop.id,
        customerName: "A",
        customerPhone: "+998901112233",
        items: [{ productId: productA.id, quantity: 1 }],
        idempotencyKey: "invalid-customer-1",
      }),
    ).rejects.toMatchObject({ code: "validation.nameLength" });

    await expect(
      createOrder({
        shopId: active.shop.id,
        customerName: "Ali Valiyev",
        customerPhone: "+998901112233",
        items: [],
        idempotencyKey: "empty-cart-key-1",
      }),
    ).rejects.toMatchObject({ code: "validation.quantityInvalid" });
  });

  it("never returns another tenant's order", async () => {
    const order = await placeOrder();
    const other = await createShopWithOwner({ name: "Boshqa" });
    expect(await getOrder(other.shop.id, order.id)).toBeNull();
    expect(await getOrder(shopId, order.id)).not.toBeNull();
  });

  it("keeps snapshots after the product is renamed or repriced", async () => {
    const order = await placeOrder();
    await db.product.update({
      where: { id: productA.id },
      data: { name: "Yangi nom", flowerCount: 30, priceUzs: 999_000n },
    });

    const stored = await getOrder(shopId, order.id);
    expect(stored!.items[0].productNameSnapshot).toBe("Qizil buket");
    expect(stored!.items[0].unitPriceUzs).toBe(450_000n);
    expect(stored!.totalUzs).toBe(975_000n);
  });
});

describe("order listing and history", () => {
  it("paginates newest first with stable cursors", async () => {
    for (let index = 0; index < 4; index += 1) {
      await placeOrder({}, `cursor-key-${index}-abcdef`);
    }
    const first = await listOrders(shopId, { take: 2 });
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).toBeTruthy();

    const second = await listOrders(shopId, { take: 2, cursor: first.nextCursor! });
    expect(second.items).toHaveLength(2);
    expect(second.nextCursor).toBeNull();
    expect(new Set([...first.items, ...second.items].map((row) => row.id)).size).toBe(4);
  });

  it("falls back safely for a cursor from another tenant", async () => {
    await placeOrder({}, "cursor-a-123456");
    const other = await createShopWithOwner({ name: "Boshqa" });
    const otherOrder = await createOrder({
      shopId: other.shop.id,
      customerName: "Boshqa",
      customerPhone: "+998901112233",
      items: [{ productId: (await createProduct(other.shop.id)).id, quantity: 1 }],
      idempotencyKey: "other-cursor-key-1",
    });
    const page = await listOrders(shopId, { take: 5, cursor: otherOrder.id });
    expect(page.items).toHaveLength(1);
  });

  it("returns superadmin history counts and rows", async () => {
    await placeOrder({}, "history-key-12345");
    const history = await getShopHistory(shopId);
    expect(history.counts).toEqual({ products: 2, orders: 1 });
    expect(history.orders[0].itemCount).toBe(2);
    expect(history.products).toHaveLength(2);
  });
});
