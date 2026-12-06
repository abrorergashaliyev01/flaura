import { beforeEach, describe, expect, it } from "vitest";
import { db, createShopWithOwner, makeImageFile, resetDatabase } from "../helpers/db";
import {
  createProduct,
  deleteProduct,
  getProduct,
  getProductsByIds,
  listProducts,
  updateProduct,
} from "@/lib/services/products";
import { getObject } from "@/lib/storage";
import { processMediaCleanupOnce } from "@/lib/worker/media-cleanup";

let actorId: string;

beforeEach(async () => {
  await resetDatabase();
  const { owner } = await createShopWithOwner();
  actorId = owner.id;
});

async function shopFixture() {
  const { shop, owner } = await createShopWithOwner({ name: `Shop ${Math.random()}` });
  return { shop, owner, actorId: owner.id };
}

const baseInput = {
  name: "Qizil atirgullar",
  description: "Yangi uzilgan atirgullar, atlas lenta bilan.",
  sellUnit: "BUKET" as const,
  flowerCount: 15,
  priceUzs: 350_000n,
};

describe("product management", () => {
  it("stores 1–3 re-encoded images and returns tenant-scoped DTOs", async () => {
    const { shop } = await shopFixture();
    const files = [await makeImageFile(), await makeImageFile("webp", "#225533")];
    const productId = await createProduct(shop.id, baseInput, files, actorId);

    const product = await getProduct(shop.id, productId);
    expect(product).not.toBeNull();
    expect(product!.images).toHaveLength(2);
    expect(product!.priceUzs).toBe(350_000n);
    expect(product!.description).toBe("Yangi uzilgan atirgullar, atlas lenta bilan.");
    expect(product!.images[0].storageKey.startsWith(`${shop.id}/`)).toBe(true);
    expect(product!.images[0].storageKey).toMatch(/\.webp$/);

    const stored = await getObject(product!.images[0].storageKey);
    expect(stored).not.toBeNull();
    expect(stored!.contentType).toBe("image/webp");
  });

  it("rejects zero images, more than three images and invalid files", async () => {
    const { shop } = await shopFixture();
    await expect(createProduct(shop.id, baseInput, [], actorId)).rejects.toMatchObject({
      code: "validation.imagesMin",
    });

    const four = await Promise.all(Array.from({ length: 4 }, () => makeImageFile()));
    await expect(createProduct(shop.id, baseInput, four, actorId)).rejects.toMatchObject({
      code: "validation.imagesMax",
    });

    const fake = new File([new TextEncoder().encode("<svg></svg>")], "evil.svg", {
      type: "image/svg+xml",
    });
    await expect(
      createProduct(shop.id, baseInput, [fake], actorId),
    ).rejects.toMatchObject({
      code: "validation.imageType",
    });

    // One image may be up to 10 MiB; anything larger is rejected with a
    // user-facing validation message before decoding.
    const oversized = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "too-big.png", {
      type: "image/png",
    });
    await expect(
      createProduct(shop.id, baseInput, [oversized], actorId),
    ).rejects.toMatchObject({
      code: "validation.imageSize",
    });
  });

  it("never exposes or mutates products across tenants", async () => {
    const a = await shopFixture();
    const b = await shopFixture();
    const productId = await createProduct(
      a.shop.id,
      baseInput,
      [await makeImageFile()],
      a.actorId,
    );

    expect(await getProduct(b.shop.id, productId)).toBeNull();
    expect(await getProductsByIds(b.shop.id, [productId])).toEqual([]);
    expect(await getProductsByIds(a.shop.id, [productId])).toHaveLength(1);

    await expect(
      updateProduct(b.shop.id, productId, baseInput, [], [], b.actorId),
    ).rejects.toMatchObject({ code: "errors.notFoundTitle" });
    await expect(deleteProduct(b.shop.id, productId, b.actorId)).rejects.toMatchObject({
      code: "errors.notFoundTitle",
    });
    expect(await getProduct(a.shop.id, productId)).not.toBeNull();
  });

  it("replaces images, queues removed objects and processes cleanup", async () => {
    const { shop } = await shopFixture();
    const productId = await createProduct(
      shop.id,
      baseInput,
      [await makeImageFile()],
      actorId,
    );
    const before = await getProduct(shop.id, productId);
    const keptImage = before!.images[0];

    await updateProduct(
      shop.id,
      productId,
      { ...baseInput, name: "Yangilangan buket", priceUzs: 400_000n },
      [await makeImageFile("png", "#663399")],
      [keptImage.id],
      actorId,
    );

    const after = await getProduct(shop.id, productId);
    expect(after!.name).toBe("Yangilangan buket");
    expect(after!.priceUzs).toBe(400_000n);
    expect(after!.images).toHaveLength(2);
    expect(after!.images[0].storageKey).toBe(keptImage.storageKey);

    expect(await db.mediaCleanupQueue.count({ where: { status: "PENDING" } })).toBe(0);
  });

  it("queues and deletes files removed during an edit", async () => {
    const { shop } = await shopFixture();
    const productId = await createProduct(
      shop.id,
      baseInput,
      [await makeImageFile(), await makeImageFile("png", "#123456")],
      actorId,
    );
    const before = await getProduct(shop.id, productId);
    const kept = before!.images[0];
    const removed = before!.images[1];

    await updateProduct(shop.id, productId, baseInput, [], [kept.id], actorId);

    const queued = await db.mediaCleanupQueue.findMany({
      where: { storageKey: removed.storageKey },
    });
    expect(queued).toHaveLength(1);
    expect(await getObject(removed.storageKey)).not.toBeNull();

    const result = await processMediaCleanupOnce(10);
    expect(result.done).toBe(1);
    expect(await getObject(removed.storageKey)).toBeNull();
    expect(await getObject(kept.storageKey)).not.toBeNull();
  });

  it("updates and clears the product description", async () => {
    const { shop } = await shopFixture();
    const productId = await createProduct(
      shop.id,
      baseInput,
      [await makeImageFile()],
      actorId,
    );
    const image = (await getProduct(shop.id, productId))!.images[0];

    await updateProduct(
      shop.id,
      productId,
      { ...baseInput, description: "Yangi izoh" },
      [],
      [image.id],
      actorId,
    );
    const updated = await getProduct(shop.id, productId);
    expect(updated!.description).toBe("Yangi izoh");

    await updateProduct(
      shop.id,
      productId,
      { ...baseInput, description: null },
      [],
      [updated!.images[0].id],
      actorId,
    );
    expect((await getProduct(shop.id, productId))!.description).toBeNull();
  });

  it("deletes a product and its image objects", async () => {
    const { shop } = await shopFixture();
    const productId = await createProduct(
      shop.id,
      baseInput,
      [await makeImageFile()],
      actorId,
    );
    const product = await getProduct(shop.id, productId);

    await deleteProduct(shop.id, productId, actorId);
    expect(await getProduct(shop.id, productId)).toBeNull();
    expect(await db.productImage.count({ where: { productId } })).toBe(0);
    expect(await db.mediaCleanupQueue.count()).toBe(1);

    await processMediaCleanupOnce(10);
    expect(await getObject(product!.images[0].storageKey)).toBeNull();
  });

  it("filters, searches and sorts only within the tenant", async () => {
    const a = await shopFixture();
    const b = await shopFixture();
    const image = async () => [await makeImageFile()];

    await createProduct(
      a.shop.id,
      {
        name: "Arzon buket",
        description: null,
        sellUnit: "BUKET",
        flowerCount: 5,
        priceUzs: 100_000n,
      },
      await image(),
      a.actorId,
    );
    await createProduct(
      a.shop.id,
      {
        name: "Qimmat buket",
        description: null,
        sellUnit: "BUKET",
        flowerCount: 51,
        priceUzs: 900_000n,
      },
      await image(),
      a.actorId,
    );
    await createProduct(
      a.shop.id,
      {
        name: "Oq atirgul",
        description: null,
        sellUnit: "DONA",
        flowerCount: 1,
        priceUzs: 25_000n,
      },
      await image(),
      a.actorId,
    );
    await createProduct(
      b.shop.id,
      {
        name: "Begona buket",
        description: null,
        sellUnit: "BUKET",
        flowerCount: 9,
        priceUzs: 1_000_000n,
      },
      await image(),
      b.actorId,
    );

    const all = await listProducts(a.shop.id, {});
    expect(all.total).toBe(3);
    expect(all.items.every((item) => item.id !== undefined)).toBe(true);

    const filtered = await listProducts(a.shop.id, {
      minPrice: 50_000n,
      maxPrice: 500_000n,
    });
    expect(filtered.items.map((item) => item.name)).toEqual(["Arzon buket"]);

    const search = await listProducts(a.shop.id, { q: "atirgul" });
    expect(search.items.map((item) => item.name)).toEqual(["Oq atirgul"]);

    const asc = await listProducts(a.shop.id, { sort: "price_asc" });
    expect(asc.items.map((item) => Number(item.priceUzs))).toEqual([
      25_000, 100_000, 900_000,
    ]);

    const desc = await listProducts(a.shop.id, { sort: "price_desc" });
    expect(desc.items.map((item) => Number(item.priceUzs))).toEqual([
      900_000, 100_000, 25_000,
    ]);
  });
});
