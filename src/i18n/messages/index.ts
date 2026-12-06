import { uzLatn, type MessageKey } from "./uz-Latn";
import { uzCyrl } from "./uz-Cyrl";
import type { Locale } from "../locale";

export const dictionaries: Record<Locale, Record<MessageKey, string>> = {
  "uz-Latn": uzLatn,
  "uz-Cyrl": uzCyrl,
};

export type Translator = (
  key: MessageKey,
  vars?: Record<string, string | number>,
) => string;

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
  );
}

export function translate(
  locale: Locale,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  return interpolate(dictionaries[locale][key], vars);
}

export function createTranslator(locale: Locale): Translator {
  return (key, vars) => translate(locale, key, vars);
}

/** Guard untrusted message keys (for example `?error=` values) before translating. */
export function hasMessage(key: unknown): key is MessageKey {
  return typeof key === "string" && Object.prototype.hasOwnProperty.call(uzLatn, key);
}

export { uzLatn, uzCyrl };
export type { MessageKey };
