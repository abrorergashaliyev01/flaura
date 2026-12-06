import { rm } from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { config as loadEnv } from "dotenv";
import { Client } from "pg";

/**
 * Prepares the test database once per Vitest run:
 *  - applies committed migrations,
 *  - truncates every application table,
 *  - removes test uploads.
 *
 * The development database is never used: TEST_DATABASE_URL must differ from
 * DATABASE_URL.
 */
export default async function globalSetup() {
  loadEnv({ path: [".env.local", ".env"], quiet: true, override: false });

  const testUrl = process.env.TEST_DATABASE_URL?.trim();
  if (!testUrl) {
    console.warn(
      "[vitest] TEST_DATABASE_URL is not set. Integration tests will fail; unit tests can still run.",
    );
    return;
  }
  if (testUrl === process.env.DATABASE_URL?.trim()) {
    throw new Error(
      "TEST_DATABASE_URL must point to a separate database, not DATABASE_URL.",
    );
  }

  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: "pipe",
  });

  const client = new Client({ connectionString: testUrl });
  await client.connect();
  try {
    await client.query(`
      TRUNCATE TABLE
        "notification_outbox",
        "media_cleanup_queue",
        "audit_logs",
        "order_items",
        "orders",
        "product_images",
        "products",
        "social_links",
        "telegram_link_tokens",
        "telegram_connections",
        "sessions",
        "shop_members",
        "shop_slug_aliases",
        "shops",
        "users"
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await client.end();
  }

  await rm(path.resolve(process.cwd(), "var/test-uploads"), {
    recursive: true,
    force: true,
  });
}
