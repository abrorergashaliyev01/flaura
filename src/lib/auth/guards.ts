import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSession, type SessionRecord } from "@/lib/auth/session";
import { getTenant, type Tenant, type TenantShop } from "@/lib/tenant/context";
import { routes } from "@/lib/routes";
import { canAccessAdmin, canAccessShop } from "@/lib/auth/permissions";
import { prisma } from "@/lib/db";

export type ShopAccess = {
  tenant: Extract<Tenant, { kind: "shop" }>;
  shop: TenantShop;
  session: SessionRecord;
  membershipId: string;
};

/**
 * Login URL that remembers the page the visitor wanted. The proxy stores the
 * path in `x-gul-path`; the login form passes it back after a successful sign-in
 * (e.g. a Telegram order link opened on a phone).
 */
async function loginWithNext(base: string): Promise<string> {
  const headerStore = await headers();
  const path = headerStore.get("x-gul-path");
  if (!path || !path.startsWith("/") || path.startsWith("//")) return base;
  return `${base}?next=${encodeURIComponent(path)}`;
}

/** Platform routes must be served from BASE_DOMAIN only. */
export async function requirePlatformTenant(): Promise<
  Extract<Tenant, { kind: "platform" }>
> {
  const tenant = await getTenant();
  if (tenant.kind !== "platform") notFound();
  return tenant;
}

/** Active tenant shop; archived and unknown hosts return 404. */
export async function requireActiveShop(): Promise<Extract<Tenant, { kind: "shop" }>> {
  const tenant = await getTenant();
  if (tenant.kind !== "shop") notFound();
  return tenant;
}

export async function requireSuperadmin(): Promise<{
  session: SessionRecord;
}> {
  await requirePlatformTenant();
  const session = await getSession();
  if (!session) redirect(await loginWithNext(routes.adminLogin));

  const allowed = canAccessAdmin({
    userId: session.userId,
    isActive: session.user.isActive,
    systemRole: session.user.systemRole,
  });
  if (!allowed) notFound();

  return { session };
}

/**
 * Requires an authenticated, active SHOP_OWNER membership for exactly the
 * current tenant. A valid session for another shop is not sufficient.
 */
export async function requireShopOwner(): Promise<ShopAccess> {
  const tenant = await requireActiveShop();
  const session = await getSession();
  if (!session) redirect(await loginWithNext(routes.shopLogin));

  const membership = await prisma.shopMember.findFirst({
    where: {
      shopId: tenant.shop.id,
      userId: session.userId,
      role: "SHOP_OWNER",
      isActive: true,
    },
    select: { id: true, shopId: true, userId: true, isActive: true, role: true },
  });

  const allowed = canAccessShop(
    {
      userId: session.userId,
      isActive: session.user.isActive,
      systemRole: session.user.systemRole,
    },
    { id: tenant.shop.id, status: tenant.shop.status },
    membership,
  );

  if (!allowed || !membership) notFound();

  return { tenant, shop: tenant.shop, session, membershipId: membership.id };
}

/** Non-redirecting variant for API route handlers. */
export async function getShopOwnerOrNull(): Promise<{
  tenant: Extract<Tenant, { kind: "shop" }>;
  session: SessionRecord;
} | null> {
  const tenant = await getTenant();
  if (tenant.kind !== "shop") return null;

  const session = await getSession();
  if (!session) return null;

  const membership = await prisma.shopMember.findFirst({
    where: {
      shopId: tenant.shop.id,
      userId: session.userId,
      role: "SHOP_OWNER",
      isActive: true,
    },
    select: { id: true },
  });

  if (
    !membership ||
    !canAccessShop(
      {
        userId: session.userId,
        isActive: session.user.isActive,
        systemRole: session.user.systemRole,
      },
      { id: tenant.shop.id, status: tenant.shop.status },
      {
        shopId: tenant.shop.id,
        userId: session.userId,
        isActive: true,
        role: "SHOP_OWNER",
      },
    )
  ) {
    return null;
  }

  return { tenant, session };
}
