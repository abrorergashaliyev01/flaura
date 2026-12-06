import { getTenant } from "@/lib/tenant/context";
import { createOrder } from "@/lib/services/orders";
import { orderSchema } from "@/lib/validation";
import { limiters } from "@/lib/rate-limit";
import { clientIpFromHeaders } from "@/lib/tenant/host";
import { expectedOriginFromRequest, requestOriginAllowed } from "@/lib/origin";
import { hasJsonContentType } from "@/lib/security";
import { AppError } from "@/lib/errors";
import { newRequestId } from "@/lib/logger";

export const dynamic = "force-dynamic";

/**
 * Public order intake. Tenant is resolved from the Host header only; the body
 * can never select a shop. Prices and totals are recomputed server-side from
 * immutable product snapshots.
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
  const limit = limiters.orderByTenantIp.hit(`order:${tenant.shop.id}:${ip}`);
  if (!limit.allowed) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = orderSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_order" }, { status: 400 });
  }

  try {
    const order = await createOrder({
      shopId: tenant.shop.id,
      customerName: parsed.data.customerName,
      customerPhone: parsed.data.customerPhone,
      items: parsed.data.items,
      idempotencyKey: parsed.data.idempotencyKey,
      requestId: newRequestId(),
    });

    return Response.json(
      {
        orderNumber: order.orderNumber,
        totalUzs: order.totalUzs.toString(),
        createdAt: order.createdAt.toISOString(),
        itemCount: order.items.length,
      },
      { status: 201, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    if (error instanceof AppError) {
      const status = error.code === "errors.notFoundTitle" ? 404 : 400;
      return Response.json({ error: error.code }, { status });
    }
    return Response.json({ error: "errors.generic" }, { status: 500 });
  }
}
