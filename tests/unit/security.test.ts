import { describe, expect, it } from "vitest";
import { isSameOrigin, safeEqual } from "@/lib/security";
import { sha256Hex, randomToken } from "@/lib/crypto";
import { RateLimiter } from "@/lib/rate-limit";

describe("constant-time comparison", () => {
  it("matches equal strings only", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });
});

describe("same-origin checks", () => {
  it("allows same origin and non-browser requests", () => {
    expect(isSameOrigin("https://shop.example.com", "https://shop.example.com")).toBe(
      true,
    );
    expect(isSameOrigin(null, "https://shop.example.com")).toBe(true);
    expect(isSameOrigin("https://shop.example.com:443", "https://shop.example.com")).toBe(
      true,
    );
  });

  it("rejects foreign, malformed and sibling origins", () => {
    expect(isSameOrigin("https://evil.com", "https://shop.example.com")).toBe(false);
    expect(isSameOrigin("https://other.example.com", "https://shop.example.com")).toBe(
      false,
    );
    expect(isSameOrigin("not a url", "https://shop.example.com")).toBe(false);
  });
});

describe("opaque tokens", () => {
  it("hashes deterministically and never returns the raw token", () => {
    const token = randomToken(24);
    expect(token).toMatch(/^[A-Za-z0-9_-]{20,120}$/);
    expect(sha256Hex(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(sha256Hex(token)).toBe(sha256Hex(token));
    expect(sha256Hex(token)).not.toContain(token);
    expect(randomToken(24)).not.toBe(token);
  });
});

describe("fixed-window rate limiter", () => {
  it("allows up to the limit then blocks until the window resets", () => {
    let now = 1_000_000;
    const limiter = new RateLimiter({ max: 2, windowMs: 60_000 }, () => now);

    expect(limiter.hit("ip").allowed).toBe(true);
    expect(limiter.hit("ip").allowed).toBe(true);
    const blocked = limiter.hit("ip");
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(60);

    expect(limiter.check("other-ip").allowed).toBe(true);

    now += 60_001;
    expect(limiter.check("ip").allowed).toBe(true);
  });

  it("tracks keys independently", () => {
    const limiter = new RateLimiter({ max: 1, windowMs: 10_000 }, () => 0);
    expect(limiter.hit("a").allowed).toBe(true);
    expect(limiter.hit("a").allowed).toBe(false);
    expect(limiter.hit("b").allowed).toBe(true);
  });
});
