import { expect, test } from "@playwright/test";
import {
  login,
  loginAdmin,
  loginOwner,
  OWNER,
  OWNER_2,
  PLATFORM,
  shopOrigin,
  shopPath,
  SUPERADMIN,
} from "./helpers";

test.describe("authentication and role separation", () => {
  test("superadmin signs in to the platform and sees only shop administration", async ({
    page,
  }) => {
    await loginAdmin(page);

    await expect(
      page.getByRole("heading", { name: "Do'konlar", exact: true }),
    ).toBeVisible();
    await expect(page.locator('aside nav a[href="/shops"]')).toBeVisible();
    await expect(page.locator('aside a[href="/dashboard/products"]')).toHaveCount(0);
    await expect(page.locator('aside a[href="/dashboard/orders"]')).toHaveCount(0);
  });

  test("shop owner signs in on the tenant host and sees exactly four nav items", async ({
    page,
  }) => {
    await loginOwner(page);

    await expect(
      page.getByRole("heading", { name: "Gullar", exact: true }),
    ).toBeVisible();
    const navLinks = page.locator('aside nav a[href^="/dashboard"]');
    await expect(navLinks).toHaveCount(4);
    await expect(page.locator('aside nav a[href="/dashboard/products"]')).toBeVisible();
    await expect(page.locator('aside nav a[href="/dashboard/orders"]')).toBeVisible();
    await expect(page.locator('aside nav a[href="/dashboard/social"]')).toBeVisible();
    await expect(page.locator('aside nav a[href="/dashboard/profile"]')).toBeVisible();
    await expect(page.locator('aside a[href="/shops"]')).toHaveCount(0);
  });

  test("rejects a wrong password without disclosing which field is wrong", async ({
    page,
  }) => {
    await login(page, PLATFORM, {
      phone: SUPERADMIN.phone,
      password: "WrongPassword123!",
    });
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Telefon yoki parol noto'g'ri." });
    await expect(alert).toBeVisible();
    await expect(page).toHaveURL(`${PLATFORM}/login`);
  });

  test("prevents owners from signing in on the platform host", async ({ page }) => {
    await login(page, PLATFORM, { phone: OWNER.phone, password: OWNER.password });
    await expect(
      page.getByRole("alert").filter({ hasText: "Telefon yoki parol noto'g'ri." }),
    ).toBeVisible();
  });

  test("prevents superadmins from signing in on a shop host", async ({ page }) => {
    await login(page, shopOrigin(OWNER.slug), {
      phone: SUPERADMIN.phone,
      password: SUPERADMIN.password,
    });
    await expect(
      page.getByRole("alert").filter({ hasText: "Telefon yoki parol noto'g'ri." }),
    ).toBeVisible();
  });

  test("redirects unauthenticated visitors to the matching login page", async ({
    page,
  }) => {
    await page.goto(`${PLATFORM}/shops`);
    await expect(page).toHaveURL(`${PLATFORM}/login?next=%2Fshops`);

    await page.goto(shopPath(OWNER.slug, "/dashboard/orders"));
    await expect(page).toHaveURL(
      `${shopOrigin(OWNER.slug)}/login?next=%2Fdashboard%2Forders`,
    );
  });

  test("returns to the requested page after login", async ({ page }) => {
    await page.goto(shopPath(OWNER.slug, "/dashboard/orders"));
    await expect(page).toHaveURL(
      `${shopOrigin(OWNER.slug)}/login?next=%2Fdashboard%2Forders`,
    );

    await page.locator("#phone").fill(OWNER.phone);
    await page.locator("#password").fill(OWNER.password);
    await page.getByRole("button", { name: /Kirish/ }).click();

    await expect(page).toHaveURL(`${shopOrigin(OWNER.slug)}/dashboard/orders`);
    await expect(
      page.getByRole("heading", { name: "Buyurtmalar", exact: true }),
    ).toBeVisible();
  });

  test("one shop owner cannot reach another shop's dashboard", async ({ page }) => {
    await loginOwner(page, OWNER_2.slug, {
      phone: OWNER_2.phone,
      password: OWNER_2.password,
    });

    // Host-only cookies are not sent to another subdomain, so the session does
    // not exist there and the guard redirects to that shop's login page.
    await page.goto(shopPath(OWNER.slug, "/dashboard/products"));
    await expect(page).toHaveURL(
      `${shopOrigin(OWNER.slug)}/login?next=%2Fdashboard%2Fproducts`,
    );
  });

  test("tenant dashboard is not served from the platform domain", async ({ page }) => {
    await loginAdmin(page);
    const response = await page.goto(`${PLATFORM}/dashboard/products`);
    expect(response?.status()).toBe(404);
  });

  test("logs out to the login page and can sign back in", async ({ page }) => {
    await loginOwner(page);
    await expect(page).toHaveURL(`${shopOrigin(OWNER.slug)}/dashboard/products`);

    await page.getByRole("button", { name: "Chiqish" }).click();
    await expect(page).toHaveURL(`${shopOrigin(OWNER.slug)}/login`);
    await expect(page.locator("#phone")).toBeVisible();
    await expect(page.getByText("Sahifa topilmadi")).toHaveCount(0);

    await page.locator("#phone").fill(OWNER.phone);
    await page.locator("#password").fill(OWNER.password);
    await page.getByRole("button", { name: /Kirish/ }).click();
    await expect(page).toHaveURL(`${shopOrigin(OWNER.slug)}/dashboard/products`);
  });
});
