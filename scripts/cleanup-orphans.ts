import "./env-bootstrap";

/**
 * Media housekeeping.
 *
 * 1. Processes `media_cleanup_queue` rows (files deleted by product edits are
 *    queued inside the DB transaction, then removed here by the worker).
 * 2. With `--scan`, lists stored objects per shop and removes files that have
 *    no `product_images` row and are older than the retention window. This
 *    catches uploads orphaned by a crash between storage write and commit.
 *
 * Usage: npm run cleanup:orphans [-- --scan] [--older-than-hours=24]
 */
async function main() {
  const scan = process.argv.includes("--scan");
  const olderArg = process.argv.find((arg) => arg.startsWith("--older-than-hours="));
  const parsed = olderArg ? Number(olderArg.split("=")[1]) : 24;
  const olderThanHours = Number.isFinite(parsed) && parsed >= 0 ? parsed : 24;

  const [{ prisma }, { processMediaCleanupOnce }, storage] = await Promise.all([
    import("@/lib/db"),
    import("@/lib/worker/media-cleanup"),
    import("@/lib/storage"),
  ]);

  try {
    const queue = await processMediaCleanupOnce(100);
    console.log(`Cleanup queue: ${queue.done} deleted, ${queue.failed} failed.`);

    if (!scan) {
      console.log("Pass --scan to remove unreferenced storage objects.");
      return;
    }

    const cutoff = Date.now() - olderThanHours * 3_600_000;
    const shops = await prisma.shop.findMany({ select: { id: true, slug: true } });
    let removed = 0;
    let kept = 0;

    for (const shop of shops) {
      const objects = await storage.listObjects(`${shop.id}/`);
      if (objects.length === 0) continue;

      const referenced = await prisma.productImage.findMany({
        where: { storageKey: { in: objects.map((object) => object.key) } },
        select: { storageKey: true },
      });
      const referencedKeys = new Set(referenced.map((row) => row.storageKey));

      for (const object of objects) {
        if (referencedKeys.has(object.key)) {
          kept += 1;
          continue;
        }
        if (object.lastModified && object.lastModified.getTime() > cutoff) {
          kept += 1;
          continue;
        }
        await storage.deleteObject(object.key);
        removed += 1;
      }
    }

    console.log(`Scan complete: ${removed} orphan object(s) removed, ${kept} retained.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Cleanup failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
