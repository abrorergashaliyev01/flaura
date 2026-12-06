import { describe, expect, it } from "vitest";
import { formatUzPhone, maskPhone, normalizeUzPhone, telHref } from "@/lib/phone";

describe("Uzbek phone normalization", () => {
  it.each([
    ["90 123 45 67", "+998901234567"],
    ["901234567", "+998901234567"],
    ["998901234567", "+998901234567"],
    ["+998 90 123-45-67", "+998901234567"],
    ["(+998) 93 555 11 22", "+998935551122"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeUzPhone(input)).toBe(expected);
  });

  it.each([
    "",
    "abc",
    "123",
    "998123456789", // operator does not start with 9
    "+1 202 555 0100", // foreign
    "90123456789", // too long
    "+998 90 123 45 67 ext 5",
  ])("rejects %s", (input) => {
    expect(normalizeUzPhone(input)).toBeNull();
  });

  it("formats and masks display values", () => {
    expect(formatUzPhone("+998901234567")).toBe("+998 90 123 45 67");
    expect(formatUzPhone("+123")).toBe("+123");
    expect(maskPhone("+998901234567")).toBe("+998***67");
    expect(maskPhone("12")).toBe("***");
    expect(telHref("+998901234567")).toBe("tel:+998901234567");
  });
});
