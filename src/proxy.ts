import { NextResponse, type NextRequest } from "next/server";

/**
 * Proxy runs on every document request. It only records the requested path so
 * the storefront layout can permanently redirect legacy shop subdomains
 * (aliases) to the canonical slug while preserving path and query.
 *
 * The alias lookup itself lives in the application layer, where the Prisma
 * client is available. Keeping the proxy database-free guarantees it stays
 * bundleable in the edge/middleware runtime and the storefront remains
 * available even if the lookup fails.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-gul-path", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|icons/|api/|.*\\.[a-zA-Z0-9]+$).*)"],
};
