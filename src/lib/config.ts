import { z } from "zod";

/**
 * Environment validation. Fails fast on boot when required configuration is
 * missing or malformed. Client bundles must never import this module.
 */

const boolString = z
  .enum(["true", "false", "1", "0"])
  .optional()
  .transform((v) => v === "1" || v === "true");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_NAME: z.string().trim().min(1).max(80).default("Flaura"),
  BASE_DOMAIN: z
    .string()
    .trim()
    .min(3)
    .max(253)
    .transform((value) =>
      value
        .toLowerCase()
        .replace(/^[a-z]+:\/\//, "")
        .replace(/\/+$/, ""),
    )
    .refine((value) => /^[a-z0-9.-]+(:\d{2,5})?$/.test(value), {
      message: "BASE_DOMAIN must be a bare hostname, optionally with a port",
    }),
  PUBLIC_SCHEME: z.enum(["http", "https"]).optional(),
  DATABASE_URL: z.string().min(1),
  SESSION_COOKIE_NAME: z.string().default("gm_session"),
  SESSION_COOKIE_DOMAIN: z.string().optional(),
  SESSION_TTL_HOURS: z.coerce
    .number()
    .int()
    .min(1)
    .max(24 * 90)
    .default(168),
  SESSION_IDLE_MINUTES: z.coerce
    .number()
    .int()
    .min(5)
    .max(24 * 60)
    .default(720),
  SUPERADMIN_BOOTSTRAP_PHONE: z.string().optional(),
  SUPERADMIN_BOOTSTRAP_PASSWORD: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_BOT_USERNAME: z.string().optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().optional(),
  TELEGRAM_API_BASE_URL: z.string().default("https://api.telegram.org"),
  TELEGRAM_TRANSPORT: z.enum(["disabled", "telegram", "fake"]).default("disabled"),
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  LOCAL_STORAGE_DIR: z.string().default("var/uploads"),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET_NAME: z.string().optional(),
  R2_PUBLIC_BASE_URL: z.string().optional(),
  MAX_IMAGE_BYTES: z.coerce
    .number()
    .int()
    .min(1024)
    .max(10 * 1024 * 1024)
    .default(10 * 1024 * 1024),
  WORKER_INTERVAL_MS: z.coerce.number().int().min(500).default(5000),
  WORKER_BATCH_SIZE: z.coerce.number().int().min(1).max(100).default(20),
  OUTBOX_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(6),
  WORKER_ONCE: boolString,
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(1000).default(3),
  LOGIN_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().min(1).default(60),
  ORDER_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(60),
  ORDER_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().min(1).default(1),
});

export type AppConfig = z.infer<typeof envSchema> & {
  scheme: "http" | "https";
  isProduction: boolean;
};

let cached: AppConfig | undefined;

export function getConfig(): AppConfig {
  if (cached) return cached;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const scheme =
    parsed.data.PUBLIC_SCHEME ??
    (parsed.data.BASE_DOMAIN.startsWith("localhost") ||
    parsed.data.BASE_DOMAIN.startsWith("127.")
      ? "http"
      : "https");

  cached = {
    ...parsed.data,
    scheme,
    isProduction: parsed.data.NODE_ENV === "production",
  };
  return cached;
}

/** Platform (superadmin) origin, no trailing slash. */
export function platformUrl(path = "/"): string {
  const c = getConfig();
  return `${c.scheme}://${c.BASE_DOMAIN}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Canonical public origin for a shop. */
export function shopOrigin(slug: string): string {
  const c = getConfig();
  return `${c.scheme}://${slug}.${c.BASE_DOMAIN}`;
}

export function shopUrl(slug: string, path = "/"): string {
  return `${shopOrigin(slug)}${path.startsWith("/") ? path : `/${path}`}`;
}

/** True when cookies should carry the Secure flag. */
export function secureCookies(): boolean {
  return getConfig().scheme === "https";
}
