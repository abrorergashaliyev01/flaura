import { defineConfig } from "@playwright/test";
import { config as loadEnv } from "dotenv";

loadEnv({ path: [".env.local", ".env"], quiet: true, override: false });

const PORT = 3010;
const BASE = `http://localhost:${PORT}`;
const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL?.trim();

if (!E2E_DATABASE_URL) {
  throw new Error("E2E_DATABASE_URL is required to run Playwright tests.");
}

/**
 * E2E runs a production build against a dedicated database and storage folder.
 * `next start` inherits these env vars, which take precedence over `.env.local`.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL: BASE,
    locale: "uz-Latn",
    timezoneId: "Asia/Tashkent",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    acceptDownloads: true,
  },
  globalSetup: "./tests/e2e/global-setup.ts",
  webServer: {
    command: `npm run start:e2e`,
    url: `${BASE}/api/health`,
    timeout: 180_000,
    reuseExistingServer: false,
    env: {
      NODE_ENV: "production",
      DATABASE_URL: E2E_DATABASE_URL,
      BASE_DOMAIN: `localhost:${PORT}`,
      PUBLIC_SCHEME: "http",
      LOCAL_STORAGE_DIR: "var/e2e-uploads",
      TELEGRAM_TRANSPORT: "fake",
      TELEGRAM_BOT_USERNAME: "gul_test_bot",
      TELEGRAM_BOT_TOKEN: "test-token",
      TELEGRAM_WEBHOOK_SECRET: "test-webhook-secret",
    },
  },
});
