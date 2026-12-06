import "./env-bootstrap";

import { execFileSync } from "node:child_process";
import { rm } from "node:fs/promises";
import path from "node:path";

/**
 * Prepares the dedicated E2E database with deterministic fixtures.
 * Never point this at the development or production database.
 */

function resolveTarget(): string {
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
  return target;
}

async function main() {
  const target = resolveTarget();
  process.env.DATABASE_URL = target;
  process.env.LOCAL_STORAGE_DIR =
    process.env.E2E_STORAGE_DIR?.trim() || "var/e2e-uploads";
  process.env.TELEGRAM_TRANSPORT = process.env.TELEGRAM_TRANSPORT || "fake";

  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: target },
    stdio: "inherit",
  });

  const storageDir = path.resolve(process.cwd(), process.env.LOCAL_STORAGE_DIR);
  await rm(storageDir, { recursive: true, force: true });

  const [{ prisma }, { resetE2eDatabase, seedE2eFixtures, E2E_FIXTURES }] =
    await Promise.all([import("@/lib/db"), import("./e2e-fixtures")]);

  try {
    await resetE2eDatabase(prisma);
    const { shopIds } = await seedE2eFixtures(prisma);

    console.log("E2E database ready.");
    console.log(
      `Superadmin: ${E2E_FIXTURES.superadmin.phone} / ${E2E_FIXTURES.superadmin.password}`,
    );
    for (const shop of E2E_FIXTURES.shops) {
      console.log(
        `Shop "${shop.name}": ${shop.slug} (owner ${shop.owner.phone} / ${shop.owner.password})`,
      );
    }
    console.log("Shop ids:", shopIds);
    console.log(`Storage: ${storageDir}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("E2E setup failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
