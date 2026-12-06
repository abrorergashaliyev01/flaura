import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { getTelegramTransport } from "@/lib/telegram/transport";
import { processOutboxOnce } from "@/lib/worker/outbox";
import { processMediaCleanupOnce } from "@/lib/worker/media-cleanup";

export async function runWorker(): Promise<void> {
  const config = getConfig();
  const transport = getTelegramTransport();
  let running = false;
  let stopping = false;

  const tick = async () => {
    if (running || stopping) return;
    running = true;
    try {
      const outbox = await processOutboxOnce(transport);
      const cleanup = await processMediaCleanupOnce();
      if (outbox.claimed > 0 || cleanup.done > 0 || cleanup.failed > 0) {
        logger.info("worker.tick", {
          ...outbox,
          cleanupDone: cleanup.done,
          cleanupFailed: cleanup.failed,
        });
      }
    } catch {
      logger.error("worker.tick_failed");
    } finally {
      running = false;
    }
  };

  if (config.WORKER_ONCE) {
    await tick();
    await prisma.$disconnect();
    return;
  }

  logger.info("worker.started", { intervalMs: config.WORKER_INTERVAL_MS });
  await tick();
  const timer = setInterval(() => {
    void tick();
  }, config.WORKER_INTERVAL_MS);

  const shutdown = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    logger.info("worker.stopping", { signal });
    clearInterval(timer);
    // Allow an in-flight batch to finish.
    for (let i = 0; i < 50 && running; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}
