import { config as loadEnv } from "dotenv";
import { defineConfig, env } from "prisma/config";

// Load local development values first, then defaults. `.env.local` is gitignored.
loadEnv({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
