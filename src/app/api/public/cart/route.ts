import { z } from "zod";
import { getTenant } from "@/lib/tenant/context";
import { getProductsByIds } from "@/lib/services/products";
import { mediaUrl } from "@/lib/media";
import { limiters } from "@/lib/rate-limit";
import { clientIpFromHeaders } from "@/lib/tenant/host";
import { expectedOriginFromRequest, requestOriginAllowed } from "@/lib/origin";
import { hasJsonContentType } from "@/lib/security";

export const dynamic = "force-dynamic";

const cartLookupSchema = z.object({
  ids: z.array(z.string().uuid()).max(50),
});

/**
 * Resolves a localStorage cart against the current tenant. Foreign or deleted
 * ids are dropped silently; prices always come from the database.
 */
export async function POST(request: Request) {
  if (!requestOriginAllowed(request, expectedOriginFromRequest(request))) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  if (!hasJsonContentType(request)) {
    return Response.json({ error: "unsupported_media_type" }, { status: 415 });
  }

  const tenant = await getTenant();
  if (tenant.kind !== "shop" || tenant.shop.status !== "ACTIVE") {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const ip = clientIpFromHeaders(request.headers);
  if (!limiters.publicApiByIp.hit(`cart:${ip}`).allowed) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = cartLookupSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_cart" }, { status: 400 });
  }

  const products = await getProductsByIds(tenant.shop.id, parsed.data.ids);

  return Response.json(
    {
      items: products.map((product) => ({
        id: product.id,
        name: product.name,
        sellUnit: product.sellUnit,
        flowerCount: product.flowerCount,
        priceUzs: product.priceUzs.toString(),
        imageUrl: product.images[0] ? mediaUrl(product.images[0].storageKey) : null,
      })),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
