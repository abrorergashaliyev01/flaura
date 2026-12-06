import type { Locale } from "@/i18n/locale";

type Money = bigint | number;

const formatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
  useGrouping: true,
});

/** UZS is always an integer. Format with thin grouping spaces and a locale suffix. */
export function formatUzs(value: Money, locale: Locale = "uz-Latn"): string {
  const numeric = typeof value === "bigint" ? value : BigInt(Math.trunc(value));
  const grouped = formatter.format(numeric).replace(/,/g, " ");
  const suffix = locale === "uz-Cyrl" ? "сўм" : "so'm";
  return grouped + " " + suffix;
}

export function formatNumber(value: Money): string {
  const numeric = typeof value === "bigint" ? value : BigInt(Math.trunc(value));
  return formatter.format(numeric).replace(/,/g, " ");
}

/** Parse a positive integer entered by a user. Returns null when invalid. */
export function parsePositiveInt(
  raw: FormDataEntryValue | null | undefined,
  max = 1_000_000_000,
): number | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/[\s,_]/g, "");
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isSafeInteger(value) || value < 1 || value > max) return null;
  return value;
}

export type PricedItem = { unitPriceUzs: bigint; quantity: number };

export function lineTotal(item: PricedItem): bigint {
  if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) {
    throw new Error("Quantity must be a positive integer");
  }
  if (item.unitPriceUzs <= 0n) throw new Error("Unit price must be positive");
  return item.unitPriceUzs * BigInt(item.quantity);
}

export function orderTotal(items: PricedItem[]): bigint {
  return items.reduce((sum, item) => sum + lineTotal(item), 0n);
}

export function toBigIntMoney(value: bigint): number {
  // UZS amounts in this market are far below Number.MAX_SAFE_INTEGER.
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Amount too large");
  return Number(value);
}
