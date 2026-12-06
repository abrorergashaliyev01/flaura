import { describe, expect, it } from "vitest";
import { buildOrderMessage, escapeHtml } from "@/lib/telegram/message";

const order = {
  orderNumber: 1,
  customerName: "<Ali & Valiyev>",
  customerPhone: "+998901112233",
  totalUzs: 950_000n,
  createdAt: new Date("2026-11-14T18:05:00Z"),
  items: [
    {
      productNameSnapshot: "Qizil <atirgul>",
      sellUnitSnapshot: "BUKET" as const,
      flowerCountSnapshot: 15,
      quantity: 2,
      unitPriceUzs: 450_000n,
      lineTotalUzs: 900_000n,
    },
    {
      productNameSnapshot: "Oq atirgul",
      sellUnitSnapshot: "DONA" as const,
      flowerCountSnapshot: 1,
      quantity: 2,
      unitPriceUzs: 25_000n,
      lineTotalUzs: 50_000n,
    },
  ],
};

describe("Telegram order message", () => {
  it("escapes user-controlled HTML in both locales", () => {
    for (const locale of ["uz-Latn", "uz-Cyrl"] as const) {
      const message = buildOrderMessage("Gul <Buketi>", order, locale);
      expect(message).not.toContain("<Ali & Valiyev>");
      expect(message).not.toContain("<atirgul>");
      expect(message).toContain("&lt;Ali &amp; Valiyev&gt;");
      expect(message).toContain("Qizil &lt;atirgul&gt;");
      expect(message).toContain("Gul &lt;Buketi&gt;");
    }
  });

  it("includes totals, quantities and localized labels", () => {
    const latin = buildOrderMessage("Gul Buketi", order, "uz-Latn");
    expect(latin).toContain("Yangi buyurtma");
    expect(latin).toContain("Buyurtma: <b>#1</b>");
    expect(latin).toContain("<b>950 000</b> so'm");
    expect(latin).toContain("2 buket × 450 000 = <b>900 000</b>");
    expect(latin).toContain("15 ta gul");

    const cyrillic = buildOrderMessage("Gul Buketi", order, "uz-Cyrl");
    expect(cyrillic).toContain("Янги буюртма");
    expect(cyrillic).toContain("<b>950 000</b> сўм");
  });

  it("links each item to its read-only order page", () => {
    const linked = {
      ...order,
      items: order.items.map((item, index) => ({
        ...item,
        url: `https://gul-buketi.example/dashboard/orders/o1/items/i${index}`,
      })),
    };
    const latin = buildOrderMessage("Gul Buketi", linked, "uz-Latn");
    expect(latin).toContain(
      '<a href="https://gul-buketi.example/dashboard/orders/o1/items/i0">Gulni ko\'rish</a>',
    );
    expect(latin).toContain(
      '<a href="https://gul-buketi.example/dashboard/orders/o1/items/i1">Gulni ko\'rish</a>',
    );

    const cyrillic = buildOrderMessage("Gul Buketi", linked, "uz-Cyrl");
    expect(cyrillic).toContain(">Гулни кўриш</a>");
  });

  it("escapes unsafe characters in item links", () => {
    const linked = {
      ...order,
      items: [{ ...order.items[0], url: 'https://shop.example/x?a=1&b="2"' }],
    };
    const message = buildOrderMessage("Gul Buketi", linked, "uz-Latn");
    expect(message).toContain('href="https://shop.example/x?a=1&amp;b=&quot;2&quot;"');
    expect(message).not.toContain('b="2"');
  });

  it("escapes all dangerous HTML characters", () => {
    expect(escapeHtml('<a href="x">&\'</a>')).toBe(
      "&lt;a href=&quot;x&quot;&gt;&amp;'&lt;/a&gt;",
    );
  });
});
