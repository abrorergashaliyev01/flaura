import { timingSafeEqual } from "node:crypto";

/** Constant-time string equality for CSRF/session verifiers. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * Same-origin check for browser state-changing API calls.
 * Requests without an Origin header (CLI/curl) are allowed and rely on other
 * controls; browsers always send Origin for cross-site POSTs.
 */
export function isSameOrigin(origin: string | null, expectedOrigin: string): boolean {
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(expectedOrigin).origin;
  } catch {
    return false;
  }
}

export function hasJsonContentType(request: Request): boolean {
  const type = request.headers.get("content-type") ?? "";
  return type.toLowerCase().includes("application/json");
}
