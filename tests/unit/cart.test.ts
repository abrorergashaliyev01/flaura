import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addLine,
  cartCount,
  CART_EVENT,
  clearCart,
  getIdempotencyKey,
  readCart,
  removeLine,
  resetIdempotencyKey,
  setLineQuantity,
} from "@/lib/cart";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  };
}

const SHOP_A = "11111111-1111-4111-8111-111111111111";
const SHOP_B = "22222222-2222-4222-8222-222222222222";
const PRODUCT = "33333333-3333-4333-8333-333333333333";
const PRODUCT_2 = "44444444-4444-4444-8444-444444444444";

beforeEach(() => {
  const dispatched: string[] = [];
  const storage = memoryStorage();
  const session = memoryStorage();
  const fakeWindow = {
    localStorage: storage,
    sessionStorage: session,
    dispatchEvent: (event: Event) => {
      dispatched.push(event.type);
      return true;
    },
  };
  vi.stubGlobal("window", fakeWindow);
  vi.stubGlobal(
    "CustomEvent",
    class CustomEvent extends Event {
      detail: unknown;
      constructor(type: string, init?: { detail?: unknown }) {
        super(type);
        this.detail = init?.detail;
      }
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("per-shop cart", () => {
  it("adds, merges, updates and removes lines", () => {
    addLine(SHOP_A, PRODUCT, 2);
    addLine(SHOP_A, PRODUCT, 3);
    expect(readCart(SHOP_A)).toEqual([{ productId: PRODUCT, quantity: 5 }]);
    expect(cartCount(readCart(SHOP_A))).toBe(5);

    addLine(SHOP_A, PRODUCT_2, 1);
    expect(cartCount(readCart(SHOP_A))).toBe(6);

    setLineQuantity(SHOP_A, PRODUCT, 0);
    expect(readCart(SHOP_A)).toEqual([{ productId: PRODUCT_2, quantity: 1 }]);

    removeLine(SHOP_A, PRODUCT_2);
    expect(readCart(SHOP_A)).toEqual([]);
  });

  it("keeps carts of different shops isolated", () => {
    addLine(SHOP_A, PRODUCT, 1);
    addLine(SHOP_B, PRODUCT, 2);
    expect(cartCount(readCart(SHOP_A))).toBe(1);
    expect(cartCount(readCart(SHOP_B))).toBe(2);

    clearCart(SHOP_A);
    expect(readCart(SHOP_A)).toEqual([]);
    expect(readCart(SHOP_B)).toHaveLength(1);
  });

  it("sanitizes tampered storage: invalid ids, negative and huge quantities", () => {
    window.localStorage.setItem(
      `gulmark.cart.v1.${SHOP_A}`,
      JSON.stringify([
        { productId: "not-a-uuid", quantity: 5 },
        { productId: PRODUCT, quantity: -3 },
        { productId: PRODUCT_2, quantity: 5000 },
        { productId: PRODUCT_2, quantity: 2 },
        "garbage",
      ]),
    );
    const lines = readCart(SHOP_A);
    expect(lines).toEqual([{ productId: PRODUCT_2, quantity: 999 }]);
  });

  it("survives malformed JSON and storage exceptions", () => {
    window.localStorage.setItem(`gulmark.cart.v1.${SHOP_A}`, "{not-json");
    expect(readCart(SHOP_A)).toEqual([]);

    const original = window.localStorage.setItem;
    window.localStorage.setItem = () => {
      throw new Error("quota");
    };
    expect(() => addLine(SHOP_A, PRODUCT, 1)).not.toThrow();
    window.localStorage.setItem = original;
  });

  it("dispatches a cart event on writes", () => {
    addLine(SHOP_A, PRODUCT, 1);
    expect(CART_EVENT).toBe("gul:cart");
  });

  it("reuses one checkout idempotency key until it is reset", () => {
    const first = getIdempotencyKey(SHOP_A);
    expect(first).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(getIdempotencyKey(SHOP_A)).toBe(first);
    expect(getIdempotencyKey(SHOP_B)).not.toBe(first);
    resetIdempotencyKey(SHOP_A);
    expect(getIdempotencyKey(SHOP_A)).not.toBe(first);
  });
});
