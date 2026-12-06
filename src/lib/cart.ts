/**
 * Per-shop cart persisted in localStorage. The key contains the immutable shop
 * id, so two shops open in the same browser never share a cart. Server prices
 * are always authoritative; this module only stores product ids and quantities.
 */

export type CartLine = { productId: string; quantity: number };

export const CART_EVENT = "gul:cart";

function storageAvailable(): boolean {
  try {
    return typeof window !== "undefined" && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

function cartKey(shopId: string): string {
  return `gulmark.cart.v1.${shopId}`;
}

function idempotencyKey(shopId: string): string {
  return `gulmark.order.v1.${shopId}`;
}

function sanitize(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];
  const lines: CartLine[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const productId = (entry as { productId?: unknown }).productId;
    const quantity = (entry as { quantity?: unknown }).quantity;
    if (typeof productId !== "string" || !/^[0-9a-f-]{36}$/i.test(productId)) continue;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1)
      continue;
    const bounded = Math.min(999, quantity);
    const existing = lines.find((line) => line.productId === productId);
    if (existing) existing.quantity = Math.min(999, existing.quantity + bounded);
    else lines.push({ productId, quantity: bounded });
    if (lines.length >= 50) break;
  }
  return lines;
}

export function readCart(shopId: string): CartLine[] {
  if (!storageAvailable()) return [];
  try {
    return sanitize(JSON.parse(window.localStorage.getItem(cartKey(shopId)) ?? "[]"));
  } catch {
    return [];
  }
}

export function writeCart(shopId: string, lines: CartLine[]): void {
  if (!storageAvailable()) return;
  try {
    const clean = sanitize(lines);
    window.localStorage.setItem(cartKey(shopId), JSON.stringify(clean));
    window.dispatchEvent(new CustomEvent(CART_EVENT, { detail: { shopId } }));
  } catch {
    // Storage may be full or disabled; the UI will simply show an empty cart.
  }
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function addLine(shopId: string, productId: string, quantity = 1): CartLine[] {
  const lines = readCart(shopId);
  const existing = lines.find((line) => line.productId === productId);
  if (existing)
    existing.quantity = Math.min(999, existing.quantity + Math.max(1, quantity));
  else lines.push({ productId, quantity: Math.min(999, Math.max(1, quantity)) });
  writeCart(shopId, lines);
  return lines;
}

export function setLineQuantity(
  shopId: string,
  productId: string,
  quantity: number,
): CartLine[] {
  const lines = readCart(shopId)
    .map((line) =>
      line.productId === productId
        ? { ...line, quantity: Math.max(0, Math.min(999, quantity)) }
        : line,
    )
    .filter((line) => line.quantity > 0);
  writeCart(shopId, lines);
  return lines;
}

export function removeLine(shopId: string, productId: string): CartLine[] {
  const lines = readCart(shopId).filter((line) => line.productId !== productId);
  writeCart(shopId, lines);
  return lines;
}

export function clearCart(shopId: string): void {
  if (!storageAvailable()) return;
  try {
    window.localStorage.removeItem(cartKey(shopId));
    window.localStorage.removeItem(idempotencyKey(shopId));
    window.dispatchEvent(new CustomEvent(CART_EVENT, { detail: { shopId } }));
  } catch {
    // Ignore.
  }
}

/**
 * Stable idempotency key for one checkout attempt. It survives accidental page
 * reloads (sessionStorage) so a double-submit cannot create two orders.
 */
export function getIdempotencyKey(shopId: string): string {
  if (!storageAvailable()) return randomKey();
  try {
    const existing = window.sessionStorage.getItem(idempotencyKey(shopId));
    if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) return existing;
    const next = randomKey();
    window.sessionStorage.setItem(idempotencyKey(shopId), next);
    return next;
  } catch {
    return randomKey();
  }
}

export function resetIdempotencyKey(shopId: string): void {
  if (!storageAvailable()) return;
  try {
    window.sessionStorage.removeItem(idempotencyKey(shopId));
  } catch {
    // Ignore.
  }
}

function randomKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}
