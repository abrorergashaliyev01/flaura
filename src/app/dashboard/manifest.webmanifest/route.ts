import { getShopOwnerOrNull } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { routes } from "@/lib/routes";

export const dynamic = "force-dynamic";

/**
 * Dashboard-only web app manifest. The storefront deliberately has none:
 * customers should use the shop website, owners install the back office.
 */
export async function GET() {
  const access = await getShopOwnerOrNull();
  if (!access) return new Response("Unauthorized", { status: 401 });

  const { locale, t } = await getTranslation();
  const name = `${access.tenant.shop.name} · ${t("dashboard.title")}`;

  const manifest = {
    id: routes.dashboard,
    name,
    short_name: access.tenant.shop.name.slice(0, 24),
    description: t("profile.installHint"),
    lang: locale,
    start_url: routes.dashboardProducts,
    scope: "/dashboard/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#faf4ec",
    theme_color: "#5e0a49",
    categories: ["business", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: t("dashboard.nav.orders"),
        url: routes.dashboardOrders,
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: t("dashboard.nav.products"),
        url: routes.dashboardProducts,
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };

  return new Response(JSON.stringify(manifest), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
