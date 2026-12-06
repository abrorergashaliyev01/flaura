import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getConfig } from "@/lib/config";

/**
 * One Prisma client per process. Connection pooling is handled by pg.
 * `globalThis` caching prevents duplicate pools during Next.js hot reload.
 */
const globalForPrisma = globalThis as unknown as { __gulPrisma?: PrismaClient };

function createClient(): PrismaClient {
  const config = getConfig();
  const adapter = new PrismaPg(config.DATABASE_URL, { schema: "public" });
  return new PrismaClient({
    adapter,
    log: config.isProduction ? ["error"] : ["error", "warn"],
  });
}

export const prisma: PrismaClient = globalForPrisma.__gulPrisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__gulPrisma = prisma;
}
