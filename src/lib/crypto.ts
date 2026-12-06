import { createHash, randomBytes } from "node:crypto";

/** Hash used for opaque server-side tokens (sessions, Telegram linking). */
export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function randomTokenHex(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}
