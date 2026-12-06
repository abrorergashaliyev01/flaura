import { getShopOwnerOrNull } from "@/lib/auth/guards";
import { shopOrigin } from "@/lib/config";
import { qrPayloadForShop, renderHeartQrPng } from "@/lib/qr";

export const dynamic = "force-dynamic";

/** 2000×2000 PNG download for print shops. */
export async function GET() {
  const access = await getShopOwnerOrNull();
  if (!access) return new Response("Unauthorized", { status: 401 });

  const shop = access.tenant.shop;
  const payload = qrPayloadForShop(shopOrigin(shop.slug));
  const png = await renderHeartQrPng(payload);

  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(png.byteLength),
      "Cache-Control": "no-store, max-age=0",
      "Content-Disposition": `attachment; filename="shop-${shop.slug}-qr.png"`,
    },
  });
}
