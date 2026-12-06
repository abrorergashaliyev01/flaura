import { expect, test } from "@playwright/test";
import { OWNER, OWNER_2, PLATFORM, shopOrigin, shopPath } from "./helpers";

const FIXTURE_ADDRESS = "Chilonzor tumani";

test.describe("tenant isolation and security boundaries", () => {
  test("permanently redirects a legacy alias while preserving path and query", async ({
    page,
  }) => {
    const response = await page.goto(shopPath("eski-gul", "/cart?ref=e2e"));

    expect(response?.status()).toBeLessThan(400);
    await expect(page).toHaveURL(shopPath(OWNER.slug, "/cart?ref=e2e"));
    await expect(page.getByRole("heading", { name: "Savat", exact: true })).toBeVisible();
  });

  test("never resolves a product id from another shop", async ({ page }) => {
    // Read a real product id from the second shop.
    await page.goto(shopPath(OWNER_2.slug));
    const productHref = await page
      .locator('article a[href^="/product/"]')
      .first()
      .getAttribute("href");
    expect(productHref).toMatch(/^\/product\/[0-9a-f-]{36}$/);
    const foreignProductId = productHref!.split("/").pop()!;

    // The same URL on the first shop must be indistinguishable from 404.
    const response = await page.goto(shopPath(OWNER.slug, productHref!));
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Sahifa topilmadi" })).toBeVisible();

    // The cart API silently drops foreign ids instead of confirming them.
    const cartResponse = await page.evaluate(async (id) => {
      const response = await fetch("/api/public/cart", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids: [id] }),
      });
      return { status: response.status, body: await response.json() };
    }, foreignProductId);

    expect(cartResponse.status).toBe(200);
    expect(cartResponse.body.items).toEqual([]);
  });

  test("serves platform and shop routes only on their own hosts", async ({ page }) => {
    const platformDashboard = await page.goto(`${PLATFORM}/dashboard/products`);
    expect(platformDashboard?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Sahifa topilmadi" })).toBeVisible();

    const shopAdmin = await page.goto(shopPath(OWNER.slug, "/shops"));
    expect(shopAdmin?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Sahifa topilmadi" })).toBeVisible();
  });

  test("keeps the shop address out of public responses", async ({ page }) => {
    const storefront = await page.goto(shopPath(OWNER.slug));
    expect(storefront?.status()).toBe(200);
    await expect(page.locator("body")).not.toContainText(FIXTURE_ADDRESS);

    const login = await page.goto(shopOrigin(OWNER.slug) + "/login");
    expect(login?.status()).toBe(200);
    await expect(page.locator("body")).not.toContainText(FIXTURE_ADDRESS);
  });
});
