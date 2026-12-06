import type { ReactNode } from "react";
import Link from "next/link";
import { getTranslation } from "@/i18n/server";
import { getConfig } from "@/lib/config";
import { routes } from "@/lib/routes";
import type { SessionRecord } from "@/lib/auth/session";
import type { TenantShop } from "@/lib/tenant/context";
import { Wordmark } from "@/components/ui/logo";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { LogoutButton } from "@/components/auth/logout-button";
import { BottomNav, SidebarNav } from "@/components/ui/nav";
import { Icon } from "@/components/ui/icon";
import { PwaRegister } from "@/components/dashboard/pwa";

export async function DashboardShell({
  session,
  shop,
  children,
}: {
  session: SessionRecord;
  shop: TenantShop;
  children: ReactNode;
}) {
  const { locale, t } = await getTranslation();
  const appName = getConfig().APP_NAME;
  const labels = {
    "uz-Latn": t("language.uzLatn"),
    "uz-Cyrl": t("language.uzCyrl"),
  };
  const navItems = [
    {
      href: routes.dashboardProducts,
      label: t("dashboard.nav.products"),
      icon: "flower" as const,
      exact: false,
    },
    {
      href: routes.dashboardOrders,
      label: t("dashboard.nav.orders"),
      icon: "receipt" as const,
      exact: false,
    },
    {
      href: routes.dashboardSocial,
      label: t("dashboard.nav.social"),
      icon: "link" as const,
      exact: false,
    },
    {
      href: routes.dashboardProfile,
      label: t("dashboard.nav.profile"),
      icon: "user" as const,
      exact: false,
    },
  ];

  const shopCard = (
    <div className="relative overflow-hidden rounded-xl bg-[linear-gradient(150deg,#5b152a,#731b34_55%,#8d2542)] p-4 text-cream-100 shadow-[0_14px_30px_-18px_rgba(91,21,42,0.9)]">
      <div className="pointer-events-none absolute -right-6 -top-6 size-20 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -bottom-8 -left-4 size-24 rounded-full bg-gold-400/10" />
      <p className="relative truncate font-display text-lg leading-tight text-cream-50">
        {shop.name}
      </p>
      <p className="relative mt-0.5 truncate text-[0.68rem] text-cream-200/70" dir="ltr">
        {shop.slug}.{getConfig().BASE_DOMAIN}
      </p>
      <a
        href="/"
        target="_blank"
        rel="noreferrer"
        className="relative mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[0.68rem] font-semibold text-cream-50 transition hover:bg-white/20"
      >
        <Icon name="external" className="size-3" />
        {t("dashboard.viewStore")}
      </a>
    </div>
  );

  const switcher = (
    <LanguageSwitcher
      locale={locale}
      label={t("a11y.language")}
      labels={labels}
      compact
      dense
    />
  );

  return (
    <div className="min-h-dvh">
      <PwaRegister enabled={process.env.NODE_ENV === "production"} />
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[17.5rem] flex-col border-r border-line bg-cream-50/90 backdrop-blur-xl lg:flex">
        <div className="border-b border-line-soft px-5 py-5">
          <Link
            href={routes.dashboardProducts}
            prefetch={false}
            className="block rounded-xl"
          >
            <Wordmark name={appName} subtitle={t("dashboard.title")} />
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">
          {shopCard}
          <div className="mt-4">
            <SidebarNav items={navItems} />
          </div>
        </div>
      </aside>

      <div className="lg:pl-[17.5rem]">
        <header className="glass-bar sticky top-0 z-30">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
              <Wordmark
                name={appName}
                subtitle={t("dashboard.title")}
                compact
                className="max-w-[8.5rem] sm:max-w-[11rem]"
              />
            </div>

            <div className="hidden min-w-0 items-center gap-2.5 lg:flex">
              <span className="size-1.5 rounded-full bg-sage-500" />
              <p className="truncate text-sm font-semibold text-ink-700">{shop.name}</p>
              <span className="text-ink-300">/</span>
              <p className="truncate text-sm text-ink-400">{t("dashboard.title")}</p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {switcher}
              <LogoutButton
                csrf={session.csrfToken}
                label={t("common.logout")}
                pendingLabel={t("common.loading")}
                compact
              />
            </div>
          </div>
        </header>

        <main id="main" className="px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-9 lg:pb-10">
          <div className="mx-auto w-full max-w-[74rem]">{children}</div>
        </main>
      </div>

      <BottomNav items={navItems} label={t("dashboard.title")} />
    </div>
  );
}
