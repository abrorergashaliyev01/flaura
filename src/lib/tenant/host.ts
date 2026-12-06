/**
 * Host / subdomain parsing. The application only trusts the Host header as
 * forwarded by the trusted reverse proxy; X-Forwarded-Host is never used for
 * tenant resolution.
 */

export type HostMatch =
  | { kind: "platform" }
  | { kind: "shop"; subdomain: string }
  | { kind: "invalid"; reason: "malformed" | "foreign_domain" | "nested_subdomain" };

const HOST_RE = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{2,5})?$/;
const SUBDOMAIN_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

export function normalizeHost(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .trim()
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^\[.*\]$/, ""); // IPv6 literals are not valid tenants
}

/**
 * Classify a Host header against the configured base domain.
 * `rose.example.com` -> shop "rose"; `example.com` -> platform.
 */
export function matchHost(
  hostHeader: string | null | undefined,
  baseDomain: string,
): HostMatch {
  const host = normalizeHost(hostHeader);
  const base = normalizeHost(baseDomain);

  if (!host || !HOST_RE.test(host)) return { kind: "invalid", reason: "malformed" };
  if (host === base) return { kind: "platform" };

  const suffix = `.${base}`;
  if (!host.endsWith(suffix)) return { kind: "invalid", reason: "foreign_domain" };

  const sub = host.slice(0, -suffix.length);
  if (sub.includes(".")) return { kind: "invalid", reason: "nested_subdomain" };
  if (!SUBDOMAIN_RE.test(sub)) return { kind: "invalid", reason: "malformed" };

  return { kind: "shop", subdomain: sub };
}

/** Extract the client IP from proxy headers, preferring the trusted edge value. */
export function clientIpFromHeaders(headers: Headers): string {
  const cf = headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "unknown";
}
