import type { ReactNode } from "react";
import Link from "next/link";
import { getTranslation } from "@/i18n/server";
import { getConfig } from "@/lib/config";
import { routes } from "@/lib/routes";
import { formatUzPhone } from "@/lib/phone";
import type { SessionRecord } from "@/lib/auth/session";
import { Wordmark } from "@/components/ui/logo";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { LogoutButton } from "@/components/auth/logout-button";
import { SidebarNav } from "@/components/ui/nav";
import { MobileMenu } from "@/components/ui/mobile-menu";
import { Icon } from "@/components/ui/icon";
import { initials } from "@/lib/initials";

export async function AdminShell({
  session,
  children,
}: {
  session: SessionRecord;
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
      href: routes.shops,
      label: t("admin.nav.shops"),
      icon: "store" as const,
      exact: false,
    },
  ];

  const userCard = (
    <div className="flex items-center gap-3 rounded-xl border border-line-soft bg-surface/80 p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-wine-700 text-xs font-bold text-cream-50">
        {initials(session.user.fullName)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink-900">
          {session.user.fullName}
        </span>
        <span className="block truncate text-[0.68rem] text-ink-400">
          {formatUzPhone(session.user.phoneE164)}
        </span>
      </span>
    </div>
  );

  const switcher = (
    <LanguageSwitcher
      locale={locale}
      label={t("a11y.language")}
      labels={labels}
      compact
    />
  );

  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[17.5rem] flex-col border-r border-line bg-cream-50/90 backdrop-blur-xl lg:flex">
        <div className="border-b border-line-soft px-5 py-5">
          <Link href={routes.shops} className="block rounded-xl">
            <Wordmark name={appName} subtitle={t("admin.nav.area")} />
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-5">
          <p className="px-3 pb-2 text-[0.62rem] font-semibold uppercase tracking-[0.18em] text-ink-400">
            {t("admin.nav.area")}
          </p>
          <SidebarNav items={navItems} />
          <div className="mt-6 rounded-xl border border-gold-200/70 bg-[#fbf4e4]/70 p-3.5">
            <p className="flex items-center gap-2 text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-gold-600">
              <Icon name="sparkles" className="size-3.5" />
              {t("admin.sidebar.domain")}
            </p>
            <p className="mt-2 truncate font-display text-sm text-ink-800" dir="ltr">
              {getConfig().BASE_DOMAIN}
            </p>
            <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-500">
              {t("admin.sidebar.domainHint")}
            </p>
          </div>
        </div>

        <div className="space-y-3 border-t border-line-soft p-3">
          {userCard}
          <div className="flex items-center justify-between gap-2 px-1">
            {switcher}
            <LogoutButton
              csrf={session.csrfToken}
              label={t("common.logout")}
              pendingLabel={t("common.loading")}
              compact
            />
          </div>
        </div>
      </aside>

      <div className="lg:pl-[17.5rem]">
        <header className="glass-bar sticky top-0 z-30">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
              <MobileMenu
                label={t("a11y.openMenu")}
                closeLabel={t("a11y.closeMenu")}
                title={appName}
              >
                <div className="space-y-4">
                  {userCard}
                  <div className="paper-divider" />
                  <SidebarNav items={navItems} />
                  <div className="paper-divider" />
                  <div className="flex items-center justify-between gap-2">
                    {switcher}
                    <LogoutButton
                      csrf={session.csrfToken}
                      label={t("common.logout")}
                      pendingLabel={t("common.loading")}
                      compact
                    />
                  </div>
                </div>
              </MobileMenu>
              <Wordmark name={appName} subtitle={t("admin.nav.area")} compact />
            </div>

            <div className="hidden min-w-0 items-center gap-2.5 lg:flex">
              <span className="size-1.5 rounded-full bg-gold-400" />
              <p className="truncate text-sm font-semibold text-ink-700">
                {t("admin.nav.area")}
              </p>
              <span className="text-ink-300">/</span>
              <p className="truncate text-sm text-ink-400">{t("admin.nav.shops")}</p>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden sm:block">{switcher}</div>
              <span className="hidden items-center gap-2 rounded-full border border-line bg-surface px-2 py-1.5 pr-3 sm:flex">
                <span className="grid size-7 place-items-center rounded-full bg-wine-700 text-[0.62rem] font-bold text-cream-50">
                  {initials(session.user.fullName)}
                </span>
                <span className="max-w-[9rem] truncate text-xs font-semibold text-ink-700">
                  {session.user.fullName}
                </span>
              </span>
              <LogoutButton
                csrf={session.csrfToken}
                label={t("common.logout")}
                pendingLabel={t("common.loading")}
                compact
                className="sm:hidden"
              />
            </div>
          </div>
        </header>

        <main id="main" className="px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
          <div className="mx-auto w-full max-w-[74rem]">{children}</div>
        </main>
      </div>
    </div>
  );
}
