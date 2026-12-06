import type { Prisma } from "@/generated/prisma/client";

export const AUDIT = {
  LOGIN_SUCCESS: "AUTH_LOGIN_SUCCESS",
  LOGIN_FAILURE: "AUTH_LOGIN_FAILURE",
  SHOP_CREATE: "SHOP_CREATE",
  SHOP_UPDATE: "SHOP_UPDATE",
  SHOP_ARCHIVE: "SHOP_ARCHIVE",
  SHOP_REACTIVATE: "SHOP_REACTIVATE",
  SHOP_SLUG_CHANGE: "SHOP_SLUG_CHANGE",
  OWNER_ADD: "OWNER_ADD",
  OWNER_REMOVE: "OWNER_REMOVE",
  OWNER_PASSWORD_RESET: "OWNER_PASSWORD_RESET",
  PRODUCT_CREATE: "PRODUCT_CREATE",
  PRODUCT_UPDATE: "PRODUCT_UPDATE",
  PRODUCT_DELETE: "PRODUCT_DELETE",
  SOCIAL_LINK_UPSERT: "SOCIAL_LINK_UPSERT",
  SOCIAL_LINK_DELETE: "SOCIAL_LINK_DELETE",
  ORDER_PHONE_UPDATE: "ORDER_PHONE_UPDATE",
  ORDER_CREATE: "ORDER_CREATE",
  TELEGRAM_LINK: "TELEGRAM_LINK",
} as const;

const SENSITIVE_KEY_RE = /pass(word)?|secret|token|cookie|authorization|hash/i;

function sanitizeMetadata(value: unknown, depth = 0): unknown {
  if (depth > 3) return "[deep]";
  if (value === null || typeof value !== "object") {
    return typeof value === "bigint" ? value.toString() : value;
  }
  if (Array.isArray(value)) return value.map((item) => sanitizeMetadata(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEY_RE.test(key)
      ? "[redacted]"
      : sanitizeMetadata(entry, depth + 1);
  }
  return out;
}

type DbLike = Prisma.TransactionClient;

/**
 * Append-only audit trail. Never pass passwords, tokens or raw request bodies.
 */
export async function audit(
  db: DbLike,
  input: {
    action: string;
    entityType: string;
    entityId: string;
    actorUserId?: string | null;
    shopId?: string | null;
    metadata?: Record<string, unknown>;
    requestId?: string | null;
  },
): Promise<void> {
  await db.auditLog.create({
    data: {
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      actorUserId: input.actorUserId ?? null,
      shopId: input.shopId ?? null,
      metadata: input.metadata
        ? (sanitizeMetadata(input.metadata) as Prisma.InputJsonValue)
        : undefined,
      requestId: input.requestId ?? null,
    },
  });
}
