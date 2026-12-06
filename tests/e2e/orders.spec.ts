import { expect, test } from "@playwright/test";
import { loginOwner, OWNER, OWNER_2, shopPath } from "./helpers";

const CART_KEY_PREFIX = "gulmark.cart.v1.";

test.describe("storefront cart and order lifecycle", () => {
  test("keeps carts per shop and delivers the order to the owner dashboard", async ({
    page,
  }) => {
    // Add a seeded bouquet from the first shop. Wait for hydration so the
    // cart button's click handler is attached before interacting.
    await page.goto(shopPath(OWNER.slug));
    await page.waitForLoadState("networkidle");
    const bouquet = page
      .locator("article")
      .filter({ hasText: "Qizil atirgullar buketi" });
    await expect(bouquet).toBeVisible();
    await bouquet.getByRole("button", { name: "Savatga qo'shish" }).click();
    await expect(page.getByRole("link", { name: "Savat (1)" })).toBeVisible();

    const cartKeys = await page.evaluate(
      (prefix) =>
        Object.keys(window.localStorage).filter((key) => key.startsWith(prefix)),
      CART_KEY_PREFIX,
    );
    expect(cartKeys).toHaveLength(1);

    // The second shop must not see or mutate the first shop's cart.
    await page.goto(shopPath(OWNER_2.slug));
    const foreignKeys = await page.evaluate(
      (prefix) =>
        Object.keys(window.localStorage).filter((key) => key.startsWith(prefix)),
      CART_KEY_PREFIX,
    );
    // localStorage is origin-scoped: the second shop starts with an empty cart.
    expect(foreignKeys).toHaveLength(0);

    await page.goto(shopPath(OWNER_2.slug, "/cart"));
    await expect(page.getByText("Savat bo'sh.")).toBeVisible();

    // The first shop's cart is still intact.
    await page.goto(shopPath(OWNER.slug, "/cart"));
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: "Savat", exact: true })).toBeVisible();
    await expect(page.locator("main")).not.toContainText("savat tozalanadi");
    await expect(
      page.getByRole("link", { name: "Qizil atirgullar buketi", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("450 000 so'm").first()).toBeVisible();

    // Increase the quantity and verify the client total is recalculated.
    await page.getByRole("button", { name: "Miqdori +" }).click();
    await expect(page.getByText("900 000 so'm").first()).toBeVisible();

    // Checkout: the server recomputes totals and normalizes the phone.
    await page.locator("#checkout-name").fill("E2E Mijoz");
    await page.locator("#checkout-phone").fill("93 555 44 33");
    await page.getByRole("button", { name: "Buyurtma berish" }).click();

    await expect(
      page.getByRole("heading", {
        name: "Buyurtma qabul qilindi, tez orada siz bilan bog'lanamiz.",
      }),
    ).toBeVisible();
    const orderNumber = (
      await page
        .getByText(/^#\d+$/)
        .first()
        .textContent()
    )
      ?.trim()
      .replace(/^#/, "");
    expect(orderNumber).toBeTruthy();
    await expect(page.getByText("900 000 so'm")).toBeVisible();

    // The cart is emptied after a successful checkout.
    const remainingKeys = await page.evaluate(
      (prefix) =>
        Object.keys(window.localStorage).filter((key) => key.startsWith(prefix)),
      CART_KEY_PREFIX,
    );
    expect(remainingKeys).toHaveLength(0);

    // The owner sees the order, its customer and the snapshot prices.
    await loginOwner(page);
    await page.goto(shopPath(OWNER.slug, "/dashboard/orders"));
    const orderLink = page.getByRole("link", { name: new RegExp(orderNumber as string) });
    await expect(orderLink).toBeVisible();
    await expect(page.getByText("900 000 so'm").first()).toBeVisible();

    await orderLink.click();
    await expect(page.getByRole("heading", { name: `#${orderNumber}` })).toBeVisible();
    await expect(page.getByText("E2E Mijoz")).toBeVisible();
    await expect(page.getByText("+998 93 555 44 33").first()).toBeVisible();
    await expect(page.getByText("Qizil atirgullar buketi").first()).toBeVisible();
    await expect(page.getByText("900 000 so'm").first()).toBeVisible();
    await expect(page.getByText("25 ta guldan iborat").first()).toBeVisible();

    // Each ordered flower links to a read-only page: the owner can inspect the
    // photos, but edit and delete actions must not be available there.
    await page.getByRole("link", { name: "Gulni ko'rish" }).first().click();
    await expect(page).toHaveURL(/\/dashboard\/orders\/[0-9a-f-]+\/items\/[0-9a-f-]+$/);
    await expect(
      page.getByRole("heading", { name: "Qizil atirgullar buketi" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Tahrirlash/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "O'chirish" })).toHaveCount(0);
    await expect(page.getByText("Buyurtmaga qaytish").first()).toBeVisible();

    // The archived address is never exposed to an owner.
    await expect(page.locator("body")).not.toContainText("Chilonzor tumani");
  });
});
