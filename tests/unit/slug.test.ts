import { describe, expect, it } from "vitest";
import {
  generateSlug,
  proposeAvailableSlug,
  RESERVED_SLUGS,
  validateSlug,
} from "@/lib/slug";

describe("shop slugs", () => {
  it("transliterates Cyrillic shop names", () => {
    expect(generateSlug("Гуллар дўкони")).toBe("gullar-dokoni");
    expect(generateSlug("Атиргул")).toBe("atirgul");
  });

  it("creates DNS-safe slugs from latin names and punctuation", () => {
    expect(generateSlug("Gul Buketi — Toshkent!")).toBe("gul-buketi-toshkent");
    expect(generateSlug("O'zbekiston güllari")).toBe("ozbekiston-gullari");
    expect(generateSlug("   ")).toBe("dokon");
  });

  it("validates format, length and reserved words", () => {
    expect(validateSlug("gul-buketi")).toEqual({ ok: true, slug: "gul-buketi" });
    expect(validateSlug("GUL-BUKETI")).toEqual({ ok: true, slug: "gul-buketi" });
    expect(validateSlug("admin")).toEqual({ ok: false, reason: "reserved" });
    expect(validateSlug("bad_slug")).toEqual({ ok: false, reason: "format" });
    expect(validateSlug("-leading")).toEqual({ ok: false, reason: "format" });
    expect(validateSlug("a")).toEqual({ ok: false, reason: "length" });
    expect(validateSlug("a".repeat(64))).toEqual({ ok: false, reason: "length" });
  });

  it("reserves infrastructure labels", () => {
    for (const label of ["www", "api", "dashboard", "login", "shops"]) {
      expect(RESERVED_SLUGS.has(label)).toBe(true);
    }
  });

  it("allocates the next free suffix and never a reserved label", () => {
    const taken = new Set(["gul", "gul-2", "gul-4", "admin"]);
    expect(proposeAvailableSlug("gul", (slug) => taken.has(slug))).toBe("gul-3");
    expect(proposeAvailableSlug("admin", () => false)).toBe("admin-2");
  });
});
