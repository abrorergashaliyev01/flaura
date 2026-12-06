import { cookies } from "next/headers";
import { LOCALE_COOKIE, isLocale, toLocale } from "@/i18n/locale";
import { getConfig, secureCookies } from "@/lib/config";
import { expectedOriginFromRequest, requestOriginAllowed } from "@/lib/origin";
import { hasJsonContentType } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const jar = await cookies();
  return Response.json(
    { locale: toLocale(jar.get(LOCALE_COOKIE)?.value) },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export async function POST(request: Request) {
  if (!requestOriginAllowed(request, expectedOriginFromRequest(request))) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  if (!hasJsonContentType(request)) {
    return Response.json({ error: "unsupported_media_type" }, { status: 415 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  const locale =
    body && typeof body === "object" ? (body as { locale?: unknown }).locale : undefined;
  if (!isLocale(locale)) {
    return Response.json({ error: "invalid_locale" }, { status: 400 });
  }

  const jar = await cookies();
  jar.set(LOCALE_COOKIE, locale, {
    httpOnly: false,
    secure: secureCookies(),
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    ...(getConfig().SESSION_COOKIE_DOMAIN
      ? { domain: getConfig().SESSION_COOKIE_DOMAIN }
      : {}),
  });

  return Response.json(
    { locale },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
