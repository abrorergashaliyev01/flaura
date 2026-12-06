import { config as loadEnv } from "dotenv";

loadEnv({ path: [".env.local", ".env"], quiet: true, override: false });

/**
 * Unit tests must never touch the development database. Integration tests use
 * TEST_DATABASE_URL exclusively; if it is missing, integration tests fail
 * loudly instead of silently wiping real data.
 */
const testUrl = process.env.TEST_DATABASE_URL?.trim();
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
}

// `NODE_ENV` is typed as read-only by @types/node; tests still need to force it.
(process.env as Record<string, string>).NODE_ENV = "test";
process.env.BASE_DOMAIN = "localhost:3000";
process.env.PUBLIC_SCHEME = "http";
process.env.LOCAL_STORAGE_DIR = "var/test-uploads";
process.env.TELEGRAM_TRANSPORT = "fake";
process.env.TELEGRAM_BOT_USERNAME = "gul_test_bot";
process.env.TELEGRAM_BOT_TOKEN = "test-token";
process.env.TELEGRAM_WEBHOOK_SECRET = "test-webhook-secret";
