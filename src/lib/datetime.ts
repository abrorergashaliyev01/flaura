import type { Locale } from "@/i18n/locale";

const LATN_MONTHS = [
  "yanvar",
  "fevral",
  "mart",
  "aprel",
  "may",
  "iyun",
  "iyul",
  "avgust",
  "sentabr",
  "oktabr",
  "noyabr",
  "dekabr",
];

const CYRL_MONTHS = [
  "январ",
  "феврал",
  "март",
  "апрел",
  "май",
  "июн",
  "июл",
  "август",
  "сентябр",
  "октябр",
  "ноябр",
  "декабр",
];

const TZ = "Asia/Tashkent";

function partsInTashkent(date: Date) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    fmt
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: parts.hour,
    minute: parts.minute,
  };
}

/** Deterministic, locale-aware date time rendering in Uzbekistan time. */
export function formatDateTime(date: Date, locale: Locale = "uz-Latn"): string {
  const p = partsInTashkent(date);
  const months = locale === "uz-Cyrl" ? CYRL_MONTHS : LATN_MONTHS;
  return `${p.day}-${months[p.month - 1]} ${p.year}, ${p.hour}:${p.minute}`;
}

export function formatDate(date: Date, locale: Locale = "uz-Latn"): string {
  const p = partsInTashkent(date);
  const months = locale === "uz-Cyrl" ? CYRL_MONTHS : LATN_MONTHS;
  return `${p.day}-${months[p.month - 1]} ${p.year}`;
}
