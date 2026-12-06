import { expect, test } from "@playwright/test";
import { loginAdmin, loginOwner, PLATFORM, shopPath, OWNER } from "./helpers";

test.describe("Uzbek Latin and Cyrillic UI", () => {
  test("switches the platform login page to Cyrillic and back", async ({ page }) => {
    await page.goto(`${PLATFORM}/login`);
    await expect(
      page.getByRole("heading", { name: "Platforma boshqaruvi" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "ЎЗ" }).click();
    await expect(
      page.getByRole("heading", { name: "Платформа бошқаруви" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "ЎЗ" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.getByRole("button", { name: "O‘Z" }).click();
    await expect(
      page.getByRole("heading", { name: "Platforma boshqaruvi" }),
    ).toBeVisible();
  });

  test("localizes the owner dashboard navigation", async ({ page }) => {
    await loginOwner(page);
    await page.locator("header").getByRole("button", { name: "ЎЗ" }).click();

    await expect(page.locator('aside nav a[href="/dashboard/products"]')).toContainText(
      "Гуллар",
    );
    await expect(page.locator('aside nav a[href="/dashboard/orders"]')).toContainText(
      "Буюртмалар",
    );
    await expect(page.locator('aside nav a[href="/dashboard/social"]')).toContainText(
      "Ижтимоий тармоқлар",
    );
    await expect(page.locator('aside nav a[href="/dashboard/profile"]')).toContainText(
      "Профил",
    );
  });

  test("localizes the public storefront and its prices", async ({ page }) => {
    await page.goto(shopPath(OWNER.slug));
    await expect(page.getByRole("searchbox", { name: "Qidirish" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Savatga qo'shish" }).first(),
    ).toBeVisible();

    // The storefront language is a cookie; switch through the API from the
    // same origin and reload, exactly like the client component does.
    await page.evaluate(async () => {
      await fetch("/api/locale", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ locale: "uz-Cyrl" }),
      });
    });
    await page.reload();

    await expect(page.getByText("сўм").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Сават" }).first()).toBeVisible();
  });

  test("admin interface is not localized into a third language", async ({ page }) => {
    await loginAdmin(page);
    const languageGroup = page.getByRole("group", { name: "Til" }).first();
    await expect(languageGroup.getByRole("button")).toHaveCount(2);
  });
});
