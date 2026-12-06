/**
 * Slug rules: lowercase latin letters, digits and single hyphens.
 * Slugs are used as DNS labels, so they must be conservative.
 */
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_MIN = 2;
export const SLUG_MAX = 63;

export const RESERVED_SLUGS = new Set([
  "www",
  "api",
  "admin",
  "login",
  "dashboard",
  "static",
  "assets",
  "mail",
  "app",
  "root",
  "superadmin",
  "support",
  "help",
  "cdn",
  "media",
  "img",
  "images",
  "blog",
  "shop",
  "shops",
  "store",
  "account",
  "auth",
  "status",
  "health",
  "sitemap",
  "robots",
  "favicon",
  "localhost",
  "test",
  "staging",
  "dev",
]);

const CYRILLIC_MAP: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "yo",
  ж: "j",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "x",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sh",
  ъ: "",
  ы: "i",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
  ў: "o",
  қ: "q",
  ғ: "g",
  ҳ: "h",
};

/** Convert a human shop name into a DNS-safe base slug (not yet unique). */
export function generateSlug(name: string): string {
  const lowered = name.trim().toLowerCase();
  const transliterated = Array.from(lowered)
    .map((ch) => CYRILLIC_MAP[ch] ?? ch)
    .join("");

  const ascii = transliterated
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    // Uzbek apostrophe forms: o' g' -> o g
    .replace(/['’`ʻʼ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");

  return ascii || "dokon";
}

export type SlugValidation =
  { ok: true; slug: string } | { ok: false; reason: "format" | "reserved" | "length" };

export function validateSlug(input: string): SlugValidation {
  const slug = input.trim().toLowerCase();
  if (RESERVED_SLUGS.has(slug)) return { ok: false, reason: "reserved" };
  if (!SLUG_RE.test(slug)) return { ok: false, reason: "format" };
  if (slug.length < SLUG_MIN || slug.length > SLUG_MAX)
    return { ok: false, reason: "length" };
  return { ok: true, slug };
}

/** Propose `base`, then `base-2`, `base-3`... skipping anything taken. */
export function proposeAvailableSlug(
  base: string,
  isTaken: (slug: string) => boolean,
): string {
  const clean = validateSlug(base).ok ? base : generateSlug(base);
  if (!isTaken(clean) && !RESERVED_SLUGS.has(clean)) return clean;
  for (let i = 2; i < 1000; i += 1) {
    const suffix = `-${i}`;
    const candidate = `${clean.slice(0, SLUG_MAX - suffix.length)}${suffix}`;
    if (!isTaken(candidate) && !RESERVED_SLUGS.has(candidate)) return candidate;
  }
  throw new Error("Unable to allocate a slug");
}

/** Stable, non-reversible tenant storage key for browser carts. */
export function cartStorageKey(shopId: string): string {
  return `cart:${shopId}`;
}
