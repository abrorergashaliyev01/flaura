import { expect, test } from "@playwright/test";
import { loginOwner, OWNER, shopPath } from "./helpers";

test.describe("social links", () => {
  test("shows fixed platform prefixes and stores only the username", async ({ page }) => {
    await loginOwner(page);
    await page.goto(shopPath(OWNER.slug, "/dashboard/social"));

    const instagram = page.locator("#social-INSTAGRAM");
    const telegram = page.locator("#social-TELEGRAM");

    // The seeded links are reduced to the editable username part.
    await expect(instagram).toHaveValue("gulbuketi");
    await expect(telegram).toHaveValue("gulbuketi");
    await expect(page.getByText("https://instagram.com/", { exact: true })).toBeVisible();
    await expect(page.getByText("https://t.me/", { exact: true })).toBeVisible();

    await instagram.fill("e2e_shop");
    await page
      .locator("form")
      .filter({ has: instagram })
      .getByRole("button", { name: /Havolani saqlash/ })
      .click();

    await expect(
      page.getByRole("status").filter({ hasText: "Havola saqlandi." }),
    ).toBeVisible();

    await page.reload();
    await expect(page.locator("#social-INSTAGRAM")).toHaveValue("e2e_shop");
    await expect(
      page.getByRole("link", { name: "instagram.com/e2e_shop" }),
    ).toBeVisible();
  });
});
