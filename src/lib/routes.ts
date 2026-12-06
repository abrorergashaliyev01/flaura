/**
 * Every user-facing route lives here so paths can change in one place.
 * Shop routes are relative to the tenant subdomain; admin routes to BASE_DOMAIN.
 */
export const routes = {
  // Platform (superadmin)
  adminLogin: "/login",
  shops: "/shops",
  shopNew: "/shops/new",
  shop: (shopId: string) => `/shops/${shopId}`,
  shopHistory: (shopId: string) => `/shops/${shopId}/history`,

  // Tenant
  storefront: "/",
  shopLogin: "/login",
  dashboard: "/dashboard",
  dashboardProducts: "/dashboard/products",
  dashboardProduct: (productId: string) => `/dashboard/products/${productId}`,
  dashboardProductNew: "/dashboard/products/new",
  dashboardProductEdit: (productId: string) => `/dashboard/products/${productId}/edit`,
  dashboardOrders: "/dashboard/orders",
  dashboardOrder: (orderId: string) => `/dashboard/orders/${orderId}`,
  dashboardOrderItem: (orderId: string, itemId: string) =>
    `/dashboard/orders/${orderId}/items/${itemId}`,
  dashboardSocial: "/dashboard/social",
  dashboardProfile: "/dashboard/profile",
  dashboardQrPreview: "/dashboard/products/qr/preview.svg",
  dashboardQrDownload: "/dashboard/products/qr/download.png",
  dashboardManifest: "/dashboard/manifest.webmanifest",
  dashboardServiceWorker: "/dashboard/sw.js",

  product: (productId: string) => `/product/${productId}`,
  cart: "/cart",

  // API
  apiHealth: "/api/health",
  apiLocale: "/api/locale",
  apiPublicCart: "/api/public/cart",
  apiPublicOrders: "/api/public/orders",
  apiTelegramWebhook: "/api/telegram/webhook",
  apiSession: "/api/auth/session",
  apiMedia: (key: string) => `/api/media/${key}`,
} as const;

/** Only allow same-origin, absolute paths in redirect parameters. */
export function safeInternalPath(
  value: string | null | undefined,
  fallback = "/",
): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (value.includes("\\") || value.includes("\n") || value.includes("\r"))
    return fallback;
  try {
    const url = new URL(value, "http://internal.invalid");
    if (url.origin !== "http://internal.invalid") return fallback;
    return `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
}
