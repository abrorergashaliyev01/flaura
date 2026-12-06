import { describe, expect, it } from "vitest";
import { clientIpFromHeaders, matchHost, normalizeHost } from "@/lib/tenant/host";

describe("host parsing", () => {
  it("normalizes case, trailing dots and whitespace", () => {
    expect(normalizeHost("  Gul.Example.COM. ")).toBe("gul.example.com");
    expect(normalizeHost(null)).toBe("");
  });

  it("treats the bare base domain as the platform", () => {
    expect(matchHost("example.com", "example.com")).toEqual({ kind: "platform" });
    expect(matchHost("example.com:3000", "example.com:3000")).toEqual({
      kind: "platform",
    });
  });

  it("extracts a single-level shop subdomain", () => {
    expect(matchHost("gul-buketi.example.com", "example.com")).toEqual({
      kind: "shop",
      subdomain: "gul-buketi",
    });
    expect(matchHost("rose.localhost:3000", "localhost:3000")).toEqual({
      kind: "shop",
      subdomain: "rose",
    });
  });

  it("rejects foreign, nested and malformed hosts", () => {
    expect(matchHost("evil.com", "example.com")).toMatchObject({
      kind: "invalid",
      reason: "foreign_domain",
    });
    expect(matchHost("a.b.example.com", "example.com")).toMatchObject({
      kind: "invalid",
      reason: "nested_subdomain",
    });
    expect(matchHost("bad_host.example.com", "example.com")).toMatchObject({
      kind: "invalid",
      reason: "malformed",
    });
    expect(matchHost("", "example.com")).toMatchObject({
      kind: "invalid",
      reason: "malformed",
    });
  });

  it("does not treat suffix lookalikes as the base domain", () => {
    expect(matchHost("notexample.com", "example.com").kind).toBe("invalid");
    expect(matchHost("example.com.evil.com", "example.com").kind).toBe("invalid");
  });

  it("prefers trusted edge IP headers", () => {
    const h = new Headers({
      "cf-connecting-ip": "203.0.113.7",
      "x-forwarded-for": "198.51.100.1, 10.0.0.1",
    });
    expect(clientIpFromHeaders(h)).toBe("203.0.113.7");
    expect(
      clientIpFromHeaders(new Headers({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" })),
    ).toBe("198.51.100.1");
    expect(clientIpFromHeaders(new Headers())).toBe("unknown");
  });
});
