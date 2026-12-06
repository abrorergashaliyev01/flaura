import { execFileSync } from "node:child_process";
import { mkdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { config as loadEnv } from "dotenv";

const FIXTURE_DIR = path.resolve("tests/e2e/.fixtures");

/**
 * Seeds the dedicated E2E database and writes deterministic image fixtures.
 * The actual seeding lives in scripts/e2e-setup.ts so it can also be run
 * manually via `npm run e2e:setup`.
 */
export default async function globalSetup() {
  loadEnv({ path: [".env.local", ".env"], quiet: true, override: false });
  const e2eUrl = process.env.E2E_DATABASE_URL?.trim();
  if (!e2eUrl) throw new Error("E2E_DATABASE_URL is required.");

  await rm(FIXTURE_DIR, { recursive: true, force: true });
  await mkdir(FIXTURE_DIR, { recursive: true });

  const flower = await sharp({
    create: { width: 800, height: 800, channels: 3, background: "#8f1f3f" },
  })
    .composite([
      {
        input: Buffer.from(
          `<svg width="800" height="800"><circle cx="400" cy="400" r="250" fill="#f4cdd5"/><circle cx="400" cy="400" r="120" fill="#b3122f"/></svg>`,
        ),
        top: 0,
        left: 0,
      },
    ])
    .png()
    .toBuffer();
  await sharp(flower).toFile(path.join(FIXTURE_DIR, "flower.png"));

  const second = await sharp({
    create: { width: 800, height: 800, channels: 3, background: "#e7d3b4" },
  })
    .webp()
    .toBuffer();
  await sharp(second).toFile(path.join(FIXTURE_DIR, "flower-2.webp"));

  execFileSync("npm", ["run", "e2e:setup"], {
    env: {
      ...process.env,
      E2E_DATABASE_URL: e2eUrl,
      E2E_STORAGE_DIR: "var/e2e-uploads",
    },
    stdio: "inherit",
  });

  // Fail fast if the production build is missing.
  await stat(path.resolve(".next/BUILD_ID"));
}
