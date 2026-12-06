import { getShopOwnerOrNull } from "@/lib/auth/guards";
import { shopOrigin } from "@/lib/config";
import { buildHeartQr, qrPayloadForShop } from "@/lib/qr";

export const dynamic = "force-dynamic";

/** Authenticated QR preview. The symbol always encodes the canonical shop URL. */
export async function GET() {
  const access = await getShopOwnerOrNull();
  if (!access) return new Response("Unauthorized", { status: 401 });

  const payload = qrPayloadForShop(shopOrigin(access.tenant.shop.slug));
  const { svg } = buildHeartQr(payload);

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Content-Disposition": "inline",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
