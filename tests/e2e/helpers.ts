import { expect, type Page } from "@playwright/test";

export const PORT = 3010;
export const PLATFORM = `http://localhost:${PORT}`;

export const SUPERADMIN = {
  phone: "+998900000001",
  password: "E2eSuperPass123!",
};

export const OWNER = {
  phone: "+998900000002",
  password: "E2eOwnerPass123!",
  slug: "gul-buketi",
};

export const OWNER_2 = {
  phone: "+998900000003",
  password: "E2eOwnerPass123!",
  slug: "atirgul",
};

export function shopOrigin(slug: string): string {
  return `http://${slug}.localhost:${PORT}`;
}

export function shopPath(slug: string, path = "/"): string {
  return `${shopOrigin(slug)}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function login(
  page: Page,
  origin: string,
  credentials: { phone: string; password: string },
): Promise<void> {
  await page.goto(`${origin}/login`);
  await page.locator("#phone").fill(credentials.phone);
  await page.locator("#password").fill(credentials.password);
  await page.getByRole("button", { name: /Kirish/ }).click();
}

export async function loginAdmin(page: Page): Promise<void> {
  await login(page, PLATFORM, SUPERADMIN);
  await page.waitForURL(`${PLATFORM}/shops`);
}

export async function loginOwner(
  page: Page,
  slug = OWNER.slug,
  credentials: { phone: string; password: string } = OWNER,
): Promise<void> {
  await login(page, shopOrigin(slug), credentials);
  await page.waitForURL(`${shopOrigin(slug)}/dashboard/products`);
}

let phoneCounter = 0;

/** A fresh valid Uzbek mobile number for each created account. */
export function uniquePhone(): string {
  phoneCounter += 1;
  const suffix = String(Date.now() + phoneCounter).slice(-7);
  return `+99890${suffix}`;
}

export async function expectToast(page: Page, text: string | RegExp): Promise<void> {
  await expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();
}
