import { describe, expect, it } from "vitest";
import {
  formatNumber,
  formatUzs,
  lineTotal,
  orderTotal,
  parsePositiveInt,
  toBigIntMoney,
} from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/datetime";

describe("money", () => {
  it("formats integer UZS with locale suffix", () => {
    expect(formatUzs(1_250_000n)).toBe("1 250 000 so'm");
    expect(formatUzs(4500, "uz-Cyrl")).toBe("4 500 сўм");
    expect(formatNumber(1_000_000n)).toBe("1 000 000");
  });

  it("rejects unsafe numeric conversions", () => {
    expect(() => toBigIntMoney(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow();
    expect(toBigIntMoney(999_999n)).toBe(999_999);
  });

  it("computes line and order totals with integer math", () => {
    expect(lineTotal({ unitPriceUzs: 125_000n, quantity: 3 })).toBe(375_000n);
    expect(
      orderTotal([
        { unitPriceUzs: 125_000n, quantity: 3 },
        { unitPriceUzs: 25_000n, quantity: 2 },
      ]),
    ).toBe(425_000n);
  });

  it("rejects zero prices and invalid quantities", () => {
    expect(() => lineTotal({ unitPriceUzs: 0n, quantity: 1 })).toThrow();
    expect(() => lineTotal({ unitPriceUzs: 100n, quantity: 0 })).toThrow();
    expect(() => lineTotal({ unitPriceUzs: 100n, quantity: 1.5 })).toThrow();
  });

  it("parses positive integers from form input", () => {
    expect(parsePositiveInt("1 250 000")).toBe(1250000);
    expect(parsePositiveInt("0")).toBeNull();
    expect(parsePositiveInt("-5")).toBeNull();
    expect(parsePositiveInt("1.5")).toBeNull();
    expect(parsePositiveInt(null)).toBeNull();
    expect(parsePositiveInt("999", 100)).toBeNull();
  });
});

describe("locale-aware dates", () => {
  // 2026-11-14T18:05:00Z is 23:05 in Tashkent (UTC+5).
  const date = new Date("2026-11-14T18:05:00Z");

  it("renders Uzbek Latin dates in Asia/Tashkent", () => {
    expect(formatDateTime(date, "uz-Latn")).toBe("14-noyabr 2026, 23:05");
    expect(formatDate(date, "uz-Latn")).toBe("14-noyabr 2026");
  });

  it("renders Uzbek Cyrillic dates", () => {
    expect(formatDateTime(date, "uz-Cyrl")).toBe("14-ноябр 2026, 23:05");
    expect(formatDate(new Date("2026-01-02T00:30:00Z"), "uz-Cyrl")).toBe("2-январ 2026");
  });

  it("rolls the date at Tashkent midnight, not UTC midnight", () => {
    expect(formatDate(new Date("2026-03-01T20:00:00Z"))).toBe("2-mart 2026");
  });
});
