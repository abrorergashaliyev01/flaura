import "./env-bootstrap";

import { rm } from "node:fs/promises";
import path from "node:path";

/** Clears all E2E data without reseeding. Useful between Playwright runs. */
async function main() {
  const target = process.env.E2E_DATABASE_URL?.trim();
  if (!target) {
    console.error("E2E_DATABASE_URL is required. Refusing to touch DATABASE_URL.");
    process.exit(1);
  }
  if (target === process.env.DATABASE_URL?.trim() && !process.argv.includes("--force")) {
    console.error(
      "E2E_DATABASE_URL equals DATABASE_URL. Use a separate database (or pass --force if you are certain).",
    );
    process.exit(1);
  }

  process.env.DATABASE_URL = target;
  process.env.LOCAL_STORAGE_DIR =
    process.env.E2E_STORAGE_DIR?.trim() || "var/e2e-uploads";

  const { prisma } = await import("@/lib/db");
  const { resetE2eDatabase } = await import("./e2e-fixtures");

  try {
    await resetE2eDatabase(prisma);
    await rm(path.resolve(process.cwd(), process.env.LOCAL_STORAGE_DIR), {
      recursive: true,
      force: true,
    });
    console.log("E2E data cleared.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("E2E reset failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
