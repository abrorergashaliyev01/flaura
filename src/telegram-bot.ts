import { setDefaultResultOrder } from "node:dns";
import { config as loadEnv } from "dotenv";

// Local environments without working IPv6 otherwise time out on Telegram API.
setDefaultResultOrder("ipv4first");

// Load local values before any application module reads process.env.
loadEnv({ path: [".env.local", ".env"], quiet: true });

const { runTelegramPoller } = await import("./lib/telegram/poll");
await runTelegramPoller();
