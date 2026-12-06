/**
 * Social URL normalization with a strict host allowlist.
 * Raw input can be a username, a path, or a full URL. Only HTTPS is ever stored.
 */

export type SocialPlatform = "INSTAGRAM" | "TELEGRAM";

const INSTAGRAM_HOSTS = new Set(["instagram.com", "www.instagram.com"]);
const TELEGRAM_HOSTS = new Set(["t.me", "telegram.me"]);
const INSTAGRAM_USER_RE = /^[A-Za-z0-9._-]{1,30}$/;
const TELEGRAM_USER_RE = /^[A-Za-z0-9_+-]{1,64}$/;

function safeSegments(pathname: string): string[] | null {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return null;
  if (segments.length > 1) return null;
  const segment = segments[0];
  if (segment === "." || segment === "..") return null;
  return [segment];
}

export function normalizeSocialUrl(
  platform: SocialPlatform,
  rawInput: string,
): string | null {
  const input = rawInput.trim();
  if (!input || input.length > 300) return null;
  if (/[\s\u0000-\u001f\u007f]/.test(input)) return null; // eslint-disable-line no-control-regex -- control characters are rejected in untrusted URLs

  let host: string | null = null;
  let pathname = "";
  let search = "";
  let hash = "";
  let hasScheme = false;

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(input)
    ? input
    : input.startsWith("instagram.com/") ||
        input.startsWith("www.instagram.com/") ||
        input.startsWith("t.me/") ||
        input.startsWith("telegram.me/")
      ? `https://${input}`
      : null;

  if (withScheme) {
    let parsed: URL;
    try {
      parsed = new URL(withScheme);
    } catch {
      return null;
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.username || parsed.password) return null;
    hasScheme = true;
    host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    pathname = parsed.pathname;
    search = parsed.search;
    hash = parsed.hash;
  }

  if (hasScheme) {
    if (search || hash) return null;
    if (platform === "INSTAGRAM") {
      if (!host || !INSTAGRAM_HOSTS.has(host)) return null;
      const segments = safeSegments(pathname);
      if (!segments || !INSTAGRAM_USER_RE.test(segments[0])) return null;
      return `https://instagram.com/${segments[0]}`;
    }
    if (!host || !TELEGRAM_HOSTS.has(host)) return null;
    const segments = safeSegments(pathname);
    if (!segments || !TELEGRAM_USER_RE.test(segments[0])) return null;
    return `https://t.me/${segments[0]}`;
  }

  // Bare username / @username / path.
  const cleaned = input.replace(/^@/, "").replace(/^\/+|\/+$/g, "");
  if (!cleaned || cleaned.includes("/")) return null;
  if (platform === "INSTAGRAM") {
    if (!INSTAGRAM_USER_RE.test(cleaned)) return null;
    return `https://instagram.com/${cleaned}`;
  }
  if (!TELEGRAM_USER_RE.test(cleaned)) return null;
  return `https://t.me/${cleaned}`;
}

export function socialHostAllowed(platform: SocialPlatform, url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return platform === "INSTAGRAM"
      ? INSTAGRAM_HOSTS.has(host)
      : TELEGRAM_HOSTS.has(host);
  } catch {
    return false;
  }
}
