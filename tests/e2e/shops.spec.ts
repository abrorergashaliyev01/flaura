import { expect, test } from "@playwright/test";
import {
  expectToast,
  login,
  loginAdmin,
  shopOrigin,
  shopPath,
  uniquePhone,
} from "./helpers";

test.describe("platform shop administration", () => {
  test("creates, searches, archives and reactivates a shop", async ({ page }) => {
    const unique = Date.now().toString(36);
    const shopName = `E2E Gul Uyi ${unique}`;
    const slug = `e2e-gul-${unique}`;
    const ownerPhone = uniquePhone();
    const ownerPassword = "E2eNewOwner123!";
    const ownerName = "E2E Egasi";
    const address = "Toshkent, Yunusobod tumani, 7-mavze";

    await loginAdmin(page);

    // Create the shop together with its first owner.
    await page.goto("/shops/new");
    await page.locator('input[name="name"]').fill(shopName);
    await page.locator('textarea[name="address"]').fill(address);
    await page.locator('input[name="orderPhone"]').fill("+998 90 777 88 99");
    await page.locator('input[name="slug"]').fill(slug);
    await page.locator('input[name="ownerPhone"]').fill(ownerPhone);
    await page.locator('input[name="ownerName"]').fill(ownerName);
    await page.locator('input[name="ownerPassword"]').fill(ownerPassword);
    await page.getByRole("button", { name: "Yaratish" }).click();

    await page.waitForURL(/\/shops\/[0-9a-f-]{36}(\?|$)/);
    await expectToast(page, "Do'kon muvaffaqiyatli yaratildi.");
    await expect(
      page.getByRole("heading", { name: shopName, exact: true }),
    ).toBeVisible();
    await expect(page.getByText(`${slug}.localhost:3010`).first()).toBeVisible();
    await expect(page.getByText(ownerName)).toBeVisible();
    await expect(page.getByText("Do'kon egalari")).toBeVisible();

    const shopId = page.url().match(/\/shops\/([0-9a-f-]{36})/)?.[1];
    expect(shopId).toBeTruthy();

    // The new storefront renders on its own subdomain.
    const liveStore = await page.goto(shopOrigin(slug));
    expect(liveStore?.status()).toBe(200);
    await expect(page.getByText(shopName).first()).toBeVisible();
    await expect(page.locator("body")).not.toContainText(address);

    // Search finds the new shop by name.
    await page.goto("/shops");
    await page.locator('input[name="q"]').fill(shopName);
    await page.locator('input[name="q"]').press("Enter");
    await expect(page).toHaveURL(/\/shops\?.*q=/);
    const row = page.locator("table tbody tr").filter({ hasText: shopName });
    await expect(row).toBeVisible();
    await expect(row).toContainText("Faol");

    // Archive it from the detail page.
    await page.goto(`/shops/${shopId}`);
    await page.getByRole("button", { name: "Do'konni arxivlash" }).click();
    const archiveDialog = page.getByRole("dialog");
    await expect(
      archiveDialog.getByRole("heading", { name: "Do'konni arxivlaysizmi?" }),
    ).toBeVisible();
    await archiveDialog.getByRole("button", { name: "Do'konni arxivlash" }).click();

    await expectToast(page, "Do'kon arxivlandi.");
    await expect(
      page.getByRole("button", { name: "Qayta faollashtirish" }),
    ).toBeVisible();

    // The storefront and login are closed while the shop is archived.
    await page.goto(shopOrigin(slug));
    await expect(page.getByRole("heading", { name: "Do'kon faol emas" })).toBeVisible();
    await page.goto(`${shopOrigin(slug)}/login`);
    await expect(page.getByRole("heading", { name: "Do'kon faol emas" })).toBeVisible();
    await expect(page.locator("#phone")).toHaveCount(0);

    const ownerDashboard = await page.goto(shopPath(slug, "/dashboard/products"));
    expect(ownerDashboard?.status()).toBe(404);

    // Reactivate the shop and verify access is restored immediately.
    await page.goto(`/shops/${shopId}`);
    await page.getByRole("button", { name: "Qayta faollashtirish" }).click();
    const reactivateDialog = page.getByRole("dialog");
    await expect(
      reactivateDialog.getByRole("heading", {
        name: "Do'konni qayta faollashtirasizmi?",
      }),
    ).toBeVisible();
    await reactivateDialog.getByRole("button", { name: "Qayta faollashtirish" }).click();

    await expectToast(page, "Do'kon qayta faollashtirildi.");

    const reopenedStore = await page.goto(shopOrigin(slug));
    expect(reopenedStore?.status()).toBe(200);
    await expect(page.getByText(shopName).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Do'kon faol emas" })).toHaveCount(0);

    await login(page, shopOrigin(slug), { phone: ownerPhone, password: ownerPassword });
    await page.waitForURL(`${shopOrigin(slug)}/dashboard/products`);
    await expect(
      page.getByRole("heading", { name: "Gullar", exact: true }),
    ).toBeVisible();
  });
});
