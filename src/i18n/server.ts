import { cookies } from "next/headers";
import { createTranslator } from "./messages";
import { LOCALE_COOKIE, toLocale, type Locale } from "./locale";

/** Server-side locale resolution: cookie only (no account-level preference yet). */
export async function getLocale(): Promise<Locale> {
  const jar = await cookies();
  return toLocale(jar.get(LOCALE_COOKIE)?.value);
}

export async function getTranslation(): Promise<{
  locale: Locale;
  t: ReturnType<typeof createTranslator>;
}> {
  const locale = await getLocale();
  return { locale, t: createTranslator(locale) };
}
