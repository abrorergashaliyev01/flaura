import { setDefaultResultOrder } from "node:dns";
import { config as loadEnv } from "dotenv";

// Match the bot entrypoint: prefer IPv4 where IPv6 has no route.
setDefaultResultOrder("ipv4first");

// Load local values before any application module reads process.env.
loadEnv({ path: [".env.local", ".env"], quiet: true });

const { runWorker } = await import("./worker/main");
await runWorker();
