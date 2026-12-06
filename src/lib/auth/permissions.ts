/**
 * Pure permission helpers — used by guards and covered by unit tests.
 * UI hiding is never a security control; these checks run on the server.
 */

export type Actor = {
  userId: string;
  isActive: boolean;
  systemRole: "SUPERADMIN" | "NONE";
};

export function canAccessAdmin(actor: Actor | null): boolean {
  return Boolean(actor && actor.isActive && actor.systemRole === "SUPERADMIN");
}

export function canAccessShop(
  actor: Actor | null,
  shop: { id: string; status: "ACTIVE" | "ARCHIVED" },
  membership: {
    shopId: string;
    userId: string;
    isActive: boolean;
    role: "SHOP_OWNER";
  } | null,
): boolean {
  if (!actor || !actor.isActive || actor.systemRole === "SUPERADMIN") return false;
  if (shop.status !== "ACTIVE") return false;
  if (!membership || !membership.isActive || membership.role !== "SHOP_OWNER")
    return false;
  return membership.shopId === shop.id && membership.userId === actor.userId;
}

export function canViewArchivedShopHistory(actor: Actor | null): boolean {
  return canAccessAdmin(actor);
}
