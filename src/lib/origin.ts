import { headers } from "next/headers";
import { getConfig } from "@/lib/config";
import { AppError } from "@/lib/errors";

/** Origin reconstructed from the trusted Host header, never from user input. */
export async function currentOrigin(): Promise<string> {
  const config = getConfig();
  const headerStore = await headers();
  const host = headerStore.get("host") ?? config.BASE_DOMAIN;
  const forwardedProto = headerStore
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const proto =
    forwardedProto === "https" || forwardedProto === "http"
      ? forwardedProto
      : config.scheme;
  return `${proto}://${host}`;
}

/**
 * Explicit same-origin verification for server actions that can be reached
 * without a session (login) and for public JSON APIs. Browser cross-site form
 * posts always carry an Origin header; requests without one are non-browser
 * and protected by other controls (rate limits, CSRF tokens, credentials).
 */
export async function assertSameOrigin(): Promise<void> {
  const headerStore = await headers();
  const origin = headerStore.get("origin");
  if (!origin) return;
  let parsed: string;
  try {
    parsed = new URL(origin).origin;
  } catch {
    throw new AppError("errors.csrf");
  }
  if (parsed !== (await currentOrigin())) throw new AppError("errors.csrf");
}

/** Same check for Request objects inside route handlers. */
export function requestOriginAllowed(request: Request, expectedOrigin: string): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(expectedOrigin).origin;
  } catch {
    return false;
  }
}

export function expectedOriginFromRequest(request: Request): string {
  const config = getConfig();
  const host = request.headers.get("host") ?? config.BASE_DOMAIN;
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const proto =
    forwardedProto === "https" || forwardedProto === "http"
      ? forwardedProto
      : config.scheme;
  return `${proto}://${host}`;
}
