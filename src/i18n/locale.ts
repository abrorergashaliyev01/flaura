export const LOCALES = ["uz-Latn", "uz-Cyrl"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "uz-Latn";
export const LOCALE_COOKIE = "locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export function toLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export function localeLabel(locale: Locale): string {
  return locale === "uz-Cyrl" ? "Ўзбекча (кирилл)" : "O'zbekcha (lotin)";
}
