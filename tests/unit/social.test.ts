import { describe, expect, it } from "vitest";
import { normalizeSocialUrl } from "@/lib/social";

describe("social URL allowlist", () => {
  it("canonicalizes Instagram input", () => {
    expect(normalizeSocialUrl("INSTAGRAM", "gulbuketi")).toBe(
      "https://instagram.com/gulbuketi",
    );
    expect(normalizeSocialUrl("INSTAGRAM", "@gul.buketi")).toBe(
      "https://instagram.com/gul.buketi",
    );
    expect(normalizeSocialUrl("INSTAGRAM", "instagram.com/gul_shop")).toBe(
      "https://instagram.com/gul_shop",
    );
    expect(normalizeSocialUrl("INSTAGRAM", "https://www.instagram.com/gulshop/")).toBe(
      "https://instagram.com/gulshop",
    );
    expect(normalizeSocialUrl("INSTAGRAM", "gul-buketi")).toBe(
      "https://instagram.com/gul-buketi",
    );
    expect(normalizeSocialUrl("INSTAGRAM", "http://instagram.com/gulshop")).toBe(
      "https://instagram.com/gulshop",
    );
  });

  it("canonicalizes Telegram input", () => {
    expect(normalizeSocialUrl("TELEGRAM", "gulbuketi")).toBe("https://t.me/gulbuketi");
    expect(normalizeSocialUrl("TELEGRAM", "https://telegram.me/gulbuketi")).toBe(
      "https://t.me/gulbuketi",
    );
    expect(normalizeSocialUrl("TELEGRAM", "t.me/+998901234567")).toBe(
      "https://t.me/+998901234567",
    );
    expect(normalizeSocialUrl("TELEGRAM", "gul-buketi")).toBe("https://t.me/gul-buketi");
  });

  it("rejects foreign hosts and deceptive subdomains", () => {
    expect(
      normalizeSocialUrl("INSTAGRAM", "https://instagram.com.evil.com/gul"),
    ).toBeNull();
    expect(
      normalizeSocialUrl("INSTAGRAM", "https://evil.com/instagram.com/gul"),
    ).toBeNull();
    expect(normalizeSocialUrl("TELEGRAM", "https://t.me.evil.com/gul")).toBeNull();
    expect(normalizeSocialUrl("TELEGRAM", "https://telegram.com/gul")).toBeNull();
  });

  it("rejects credentials, query strings, fragments and nested paths", () => {
    expect(
      normalizeSocialUrl("INSTAGRAM", "https://user:pass@instagram.com/gul"),
    ).toBeNull();
    expect(
      normalizeSocialUrl("INSTAGRAM", "https://instagram.com/gul?ref=spam"),
    ).toBeNull();
    expect(normalizeSocialUrl("INSTAGRAM", "https://instagram.com/gul#bio")).toBeNull();
    expect(normalizeSocialUrl("INSTAGRAM", "https://instagram.com/gul/p/123")).toBeNull();
    expect(normalizeSocialUrl("TELEGRAM", "https://t.me/gul/123")).toBeNull();
  });

  it("rejects control characters, whitespace and invalid usernames", () => {
    expect(normalizeSocialUrl("INSTAGRAM", "gul shop")).toBeNull();
    expect(normalizeSocialUrl("INSTAGRAM", "gul\u0000shop")).toBeNull();
    expect(normalizeSocialUrl("INSTAGRAM", "a".repeat(31))).toBeNull();
    expect(normalizeSocialUrl("TELEGRAM", "bad#name")).toBeNull();
    expect(normalizeSocialUrl("INSTAGRAM", "https://[::1]/gul")).toBeNull();
    expect(normalizeSocialUrl("INSTAGRAM", "")).toBeNull();
  });
});
