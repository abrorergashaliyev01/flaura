import { config as loadEnv } from "dotenv";

/**
 * Loads local environment files for standalone `tsx` scripts. Import this
 * module before any application module so `process.env` is populated before
 * `src/lib/config.ts` validates and caches it. Existing process variables
 * always win, which lets tests point scripts at a dedicated database.
 */
loadEnv({ path: [".env.local", ".env"], quiet: true, override: false });
