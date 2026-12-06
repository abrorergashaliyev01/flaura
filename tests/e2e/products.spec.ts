import { expect, test } from "@playwright/test";
import path from "node:path";
import { loginOwner, shopPath, OWNER } from "./helpers";

const FLOWER = path.resolve("tests/e2e/.fixtures/flower.png");
const FLOWER_2 = path.resolve("tests/e2e/.fixtures/flower-2.webp");

test.describe("product management and QR", () => {
  test("creates, edits, previews QR and deletes a product", async ({ page }) => {
    await loginOwner(page);
    await page.getByRole("link", { name: /Yangi mahsulot/ }).click();
    await expect(page).toHaveURL(/\/dashboard\/products\/new$/);

    const name = `E2E atirgul ${Date.now()}`;
    await page.locator('input[name="name"]').fill(name);
    await page.locator('input[name="flowerCount"]').fill("21");
    await page.locator('input[name="priceUzs"]').fill("375000");
    await page.locator('input[name="images"]').setInputFiles([FLOWER, FLOWER_2]);

    await expect(page.getByText("2 / 3 rasm")).toBeVisible();
    await page.getByRole("button", { name: "Mahsulot qo'shish" }).click();
    await page.waitForURL(/\/dashboard\/products(\?|$)/);
    await expect(
      page.getByRole("status").filter({ hasText: "Mahsulot qo'shildi." }),
    ).toBeVisible();

    const card = page.locator("article").filter({ hasText: name });
    await expect(card).toBeVisible();
    await expect(card).toContainText("375 000 so'm");
    await expect(card).toContainText("21 ta guldan iborat");

    // QR preview is a real, non-empty SVG and the download is a PNG.
    await page.getByRole("button", { name: "QR kod yaratish" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "QR kod" })).toBeVisible();
    const preview = dialog.getByRole("img");
    await expect(preview).toBeVisible();
    await expect
      .poll(async () => preview.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);

    const previewResponse = await page.request.get(
      shopPath(OWNER.slug, "/dashboard/products/qr/preview.svg"),
    );
    expect(previewResponse.status()).toBe(200);
    expect(previewResponse.headers()["content-type"]).toContain("image/svg+xml");

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      dialog.getByRole("link", { name: /PNG yuklab olish/ }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.png$/);
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const { stat } = await import("node:fs/promises");
    expect((await stat(downloadPath!)).size).toBeGreaterThan(10_000);

    await dialog.getByRole("button", { name: "Bekor qilish" }).click();
    await expect(dialog).toBeHidden();

    // Edit the product and keep the existing images.
    await card.getByRole("link", { name: /Tahrirlash/ }).click();
    await expect(page).toHaveURL(/\/edit$/);
    const editedName = `${name} yangilangan`;
    await page.locator('input[name="name"]').fill(editedName);
    await page.locator('input[name="priceUzs"]').fill("410000");
    await page.getByRole("button", { name: "O'zgarishlarni saqlash" }).click();
    await page.waitForURL(/\/dashboard\/products(\?|$)/);
    await expect(
      page.getByRole("status").filter({ hasText: "Mahsulot yangilandi." }),
    ).toBeVisible();

    const editedCard = page.locator("article").filter({ hasText: editedName });
    await expect(editedCard).toBeVisible();
    await expect(editedCard).toContainText("410 000 so'm");

    // The public catalogue shows the new price and supports search + price range.
    await page.goto(shopPath(OWNER.slug));
    await page.locator("#store-search").fill(editedName);
    await page.locator("#store-max").fill("500000");
    await page.getByRole("button", { name: "Qo'llash" }).click();
    await expect(page).toHaveURL(/q=/);
    await expect(page).toHaveURL(/max=500000/);
    await expect(page.getByText(editedName).first()).toBeVisible();
    await expect(page.getByText("410 000 so'm").first()).toBeVisible();

    // Delete the product, confirm the dialog and verify it disappears.
    await page.goto(shopPath(OWNER.slug, "/dashboard/products"));
    const deleteCard = page.locator("article").filter({ hasText: editedName });
    await deleteCard.getByRole("button", { name: "O'chirish" }).click();
    const confirmDialog = page.getByRole("dialog");
    await expect(confirmDialog).toContainText("Mahsulot katalogdan olib tashlanadi");
    await confirmDialog.getByRole("button", { name: "O'chirish" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Mahsulot o'chirildi." }),
    ).toBeVisible();
    await expect(page.locator("article").filter({ hasText: editedName })).toHaveCount(0);
  });

  test("rejects a product without an image on the client", async ({ page }) => {
    await loginOwner(page);
    await page.goto(shopPath(OWNER.slug, "/dashboard/products/new"));

    await page.locator('input[name="name"]').fill("Rasmsiz mahsulot");
    await page.locator('input[name="priceUzs"]').fill("120000");
    await page.getByRole("button", { name: "Mahsulot qo'shish" }).click();

    await expect(page.getByText("Kamida bitta rasm bo'lishi kerak.")).toBeVisible();
    await expect(page).toHaveURL(/\/dashboard\/products\/new$/);
  });

  test("uses two mobile columns, hides sort and opens the product page from a card", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginOwner(page);
    await page.goto(shopPath(OWNER.slug, "/dashboard/products"));

    await expect(page.locator("#product-sort")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Menyuni ochish" })).toHaveCount(0);

    const cards = page.locator("article");
    await expect(cards.nth(1)).toBeVisible();
    const first = await cards.nth(0).boundingBox();
    const second = await cards.nth(1).boundingBox();
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(Math.abs(first!.y - second!.y)).toBeLessThan(20);

    await page
      .getByRole("link", { name: /^Batafsil:/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/dashboard\/products\/[0-9a-f-]+$/);
    await expect(page.getByRole("link", { name: /Tahrirlash/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "O'chirish" })).toBeVisible();
  });
});
