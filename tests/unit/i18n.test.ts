import { describe, expect, it } from "vitest";
import { createTranslator, dictionaries, hasMessage, translate } from "@/i18n/messages";
import { LOCALES, isLocale, toLocale } from "@/i18n";

describe("i18n dictionaries", () => {
  it("has exactly the same keys in Latin and Cyrillic", () => {
    const latin = Object.keys(dictionaries["uz-Latn"]).sort();
    const cyrillic = Object.keys(dictionaries["uz-Cyrl"]).sort();
    expect(cyrillic).toEqual(latin);
  });

  it("has no empty or untranslated placeholder values", () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(dictionaries[locale])) {
        expect(value.trim(), `${locale}:${key}`).not.toBe("");
        expect(value, `${locale}:${key}`).not.toBe(key);
      }
    }
  });

  it("actually differs between locales for core navigation", () => {
    for (const key of [
      "meta.products",
      "meta.orders",
      "meta.social",
      "meta.profile",
    ] as const) {
      expect(dictionaries["uz-Cyrl"][key]).not.toBe(dictionaries["uz-Latn"][key]);
    }
  });

  it("interpolates named variables and leaves unknown ones intact", () => {
    expect(translate("uz-Latn", "products.formImageCount", { count: 2 })).toBe(
      "2 / 3 rasm",
    );
    expect(translate("uz-Latn", "products.formImageCount", {})).toContain("{count}");
    const t = createTranslator("uz-Cyrl");
    expect(t("common.save")).toBe("Сақлаш");
  });

  it("guards untrusted message keys", () => {
    expect(hasMessage("common.save")).toBe(true);
    expect(hasMessage("__proto__")).toBe(false);
    expect(hasMessage("constructor")).toBe(false);
    expect(hasMessage("<script>")).toBe(false);
    expect(hasMessage(5)).toBe(false);
  });

  it("falls back to the default locale for unknown values", () => {
    expect(toLocale("uz-Cyrl")).toBe("uz-Cyrl");
    expect(toLocale("en")).toBe("uz-Latn");
    expect(toLocale(undefined)).toBe("uz-Latn");
    expect(isLocale("uz-Latn")).toBe(true);
    expect(isLocale("ru")).toBe(false);
  });
});
