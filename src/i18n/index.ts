import { createTranslator, dictionaries, type Translator } from "./messages";
import type { Locale } from "./locale";

export {
  LOCALES,
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  isLocale,
  toLocale,
  localeLabel,
} from "./locale";
export type { Locale } from "./locale";
export { dictionaries };
export type { MessageKey } from "./messages/uz-Latn";
export type { Translator };

export function translatorFor(locale: Locale): Translator {
  return createTranslator(locale);
}

export { hasMessage } from "./messages";
