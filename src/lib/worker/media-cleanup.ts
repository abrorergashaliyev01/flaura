import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { deleteObject } from "@/lib/storage";

const MAX_ATTEMPTS = 10;

/** Deletes storage objects for removed products/images. */
export async function processMediaCleanupOnce(
  batchSize = 20,
): Promise<{ done: number; failed: number }> {
  const rows = await prisma.mediaCleanupQueue.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: batchSize,
    select: { id: true, storageKey: true, attemptCount: true },
  });

  let done = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      await deleteObject(row.storageKey);
      await prisma.mediaCleanupQueue.update({
        where: { id: row.id },
        data: { status: "DONE", lastErrorCode: null },
      });
      done += 1;
    } catch {
      const attempts = row.attemptCount + 1;
      await prisma.mediaCleanupQueue.update({
        where: { id: row.id },
        data: {
          attemptCount: attempts,
          status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
          lastErrorCode: "storage_delete_failed",
        },
      });
      failed += 1;
      logger.warn("media_cleanup.failed", { queueId: row.id, attempts });
    }
  }

  return { done, failed };
}
