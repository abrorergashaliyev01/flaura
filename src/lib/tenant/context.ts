import { headers } from "next/headers";
import { cache } from "react";
import { prisma } from "@/lib/db";
import { matchHost } from "@/lib/tenant/host";
import { getConfig } from "@/lib/config";
import type { ShopStatus } from "@/generated/prisma/client";

export type TenantShop = {
  id: string;
  name: string;
  slug: string;
  orderPhone: string;
  status: ShopStatus;
  createdAt: Date;
};

export type Tenant =
  | { kind: "platform" }
  | {
      kind: "shop";
      shop: TenantShop;
      matchedSlug: string;
      viaAlias: boolean;
    }
  | { kind: "archived"; shop: TenantShop; matchedSlug: string }
  | { kind: "unknown"; reason: "invalid_host" | "not_found" };

const shopSelect = {
  id: true,
  name: true,
  slug: true,
  orderPhone: true,
  status: true,
  createdAt: true,
} as const;

/**
 * Resolves the tenant for this request exclusively from the validated Host
 * header. `shop_id` is never read from user input.
 */
export const getTenant = cache(async (): Promise<Tenant> => {
  const headerStore = await headers();
  const match = matchHost(headerStore.get("host"), getConfig().BASE_DOMAIN);

  if (match.kind === "platform") return { kind: "platform" };
  if (match.kind !== "shop") return { kind: "unknown", reason: "invalid_host" };

  const shop = await prisma.shop.findFirst({
    where: {
      OR: [{ slug: match.subdomain }, { aliases: { some: { slug: match.subdomain } } }],
    },
    select: shopSelect,
  });

  if (!shop) return { kind: "unknown", reason: "not_found" };

  if (shop.status === "ARCHIVED") {
    return { kind: "archived", shop, matchedSlug: match.subdomain };
  }

  return {
    kind: "shop",
    shop,
    matchedSlug: match.subdomain,
    viaAlias: shop.slug !== match.subdomain,
  };
});

export function tenantShop(tenant: Tenant): TenantShop | null {
  return tenant.kind === "shop" ? tenant.shop : null;
}
