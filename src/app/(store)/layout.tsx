import type { Metadata } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant/context";
import { getTranslation } from "@/i18n/server";
import { listSocialLinks } from "@/lib/services/social";
import { routes } from "@/lib/routes";
import { shopUrl } from "@/lib/config";
import { Icon } from "@/components/ui/icon";
import { StoreHeader } from "@/components/store/store-header";
import { MobileCartBar } from "@/components/store/mobile-cart-bar";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getTenant();
  if (tenant.kind !== "shop") return { title: "Do'kon" };
  const { t } = await getTranslation();
  return {
    title: tenant.shop.name,
    description: `${tenant.shop.name} — ${t("store.tagline")}`,
    openGraph: {
      title: tenant.shop.name,
      description: t("store.tagline"),
      type: "website",
    },
  };
}

export default async function StoreLayout({ children }: { children: ReactNode }) {
  const tenant = await getTenant();

  if (tenant.kind === "platform") redirect(routes.shops);
  if (tenant.kind === "unknown") notFound();

  // Legacy alias subdomains permanently redirect to the canonical shop slug,
  // preserving the requested path and query. The path is written by the proxy
  // and validated here so it can never redirect off-site.
  if (tenant.kind === "shop" && tenant.viaAlias) {
    const requestHeaders = await headers();
    const requested = requestHeaders.get("x-gul-path") ?? "/";
    const path =
      requested.startsWith("/") && !requested.startsWith("//") ? requested : "/";
    permanentRedirect(shopUrl(tenant.shop.slug, path));
  }

  if (tenant.kind === "archived") {
    const { t } = await getTranslation();
    return (
      <div className="shell-bg grid min-h-dvh place-items-center px-4 py-12">
        <div className="card w-full max-w-lg p-8 text-center sm:p-10">
          <span className="mx-auto grid size-16 place-items-center rounded-full border border-wine-100 bg-wine-50 text-wine-500">
            <Icon name="archive" className="size-7" />
          </span>
          <h1 className="mt-5 font-display text-2xl text-ink-900">
            {t("errors.archivedTitle")}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-500">
            {t("errors.archivedText")}
          </p>
          <div className="ornament-line mt-6 text-[0.62rem] font-semibold uppercase tracking-[0.18em]">
            {tenant.shop.name}
          </div>
        </div>
      </div>
    );
  }

  const { locale, t } = await getTranslation();
  const socials = await listSocialLinks(tenant.shop.id);

  return (
    <div className="flex min-h-dvh flex-col">
      <StoreHeader shop={tenant.shop} socials={socials} locale={locale} t={t} />
      <main id="main" className="flex-1 pb-24 sm:pb-0">
        {children}
      </main>
      <MobileCartBar shopId={tenant.shop.id} label={t("store.viewCart")} />
    </div>
  );
}
