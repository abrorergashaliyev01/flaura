import { getSession } from "@/lib/auth/session";
import { getTenant } from "@/lib/tenant/context";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Safe session introspection for client helpers. Never returns password hashes,
 * CSRF tokens, shop addresses or membership rows.
 */
export async function GET() {
  const session = await getSession();
  const tenant = await getTenant();

  if (!session) {
    return Response.json(
      { authenticated: false },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }

  const base = {
    authenticated: true as const,
    user: {
      id: session.userId,
      fullName: session.user.fullName,
      systemRole: session.user.systemRole,
    },
    tenant: { kind: tenant.kind },
  };

  if (tenant.kind !== "shop") {
    return Response.json(base, { headers: { "Cache-Control": "no-store, max-age=0" } });
  }

  const membership = await prisma.shopMember.findFirst({
    where: {
      shopId: tenant.shop.id,
      userId: session.userId,
      role: "SHOP_OWNER",
      isActive: true,
    },
    select: { role: true },
  });

  return Response.json(
    {
      ...base,
      shop: membership
        ? {
            id: tenant.shop.id,
            name: tenant.shop.name,
            slug: tenant.shop.slug,
            role: membership.role,
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
