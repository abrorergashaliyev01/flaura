import type { Metadata } from "next";
import Link from "next/link";
import { getTranslation } from "@/i18n/server";
import { hasMessage } from "@/i18n";
import type { MessageKey } from "@/i18n/messages/uz-Latn";
import { getAdminShopStats, listAdminShops } from "@/lib/services/shops";
import { getConfig } from "@/lib/config";
import { routes } from "@/lib/routes";
import { formatDate, formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { Icon } from "@/components/ui/icon";
import { buttonClass } from "@/components/ui/button";
import { ShopStatusBadge } from "@/components/admin/status-badge";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Do'konlar" };

type SearchParams = {
  tab?: string;
  q?: string;
  page?: string;
  ok?: string;
  error?: string;
};

const TABS = ["all", "active", "archived"] as const;
type Tab = (typeof TABS)[number];

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export default async function ShopsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const { locale, t } = await getTranslation();

  const rawTab = first(params.tab);
  const tab: Tab = (TABS as readonly string[]).includes(rawTab) ? (rawTab as Tab) : "all";
  const q = first(params.q).slice(0, 80);
  const page = Math.max(1, Number.parseInt(first(params.page) || "1", 10) || 1);
  const status = tab === "active" ? "ACTIVE" : tab === "archived" ? "ARCHIVED" : "ALL";

  const [result, stats] = await Promise.all([
    listAdminShops({ q, status, page }),
    getAdminShopStats(),
  ]);

  const baseDomain = getConfig().BASE_DOMAIN;
  const flashKey = first(params.error) || first(params.ok);
  const flash = hasMessage(flashKey) ? (flashKey as MessageKey) : null;
  const flashTone = first(params.error) ? "error" : "success";

  const tabLabel: Record<Tab, string> = {
    all: t("admin.shops.allTab"),
    active: t("admin.shops.activeTab"),
    archived: t("admin.shops.archivedTab"),
  };

  const hrefForTab = (next: Tab) => {
    const search = new URLSearchParams();
    if (next !== "all") search.set("tab", next);
    if (q) search.set("q", q);
    const query = search.toString();
    return query ? `${routes.shops}?${query}` : routes.shops;
  };

  const statCards = [
    {
      label: t("admin.stats.total"),
      value: stats.total,
      icon: "store" as const,
      tone: "wine",
    },
    {
      label: t("admin.stats.active"),
      value: stats.active,
      icon: "leaf" as const,
      tone: "sage",
    },
    {
      label: t("admin.stats.archived"),
      value: stats.archived,
      icon: "archive" as const,
      tone: "sand",
    },
    {
      label: t("admin.stats.orders"),
      value: stats.orders,
      icon: "receipt" as const,
      tone: "gold",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("admin.nav.area")}
        title={t("admin.shops.title")}
        description={t("admin.shops.subtitle")}
        actions={
          <Link href={routes.shopNew} className={buttonClass("primary")}>
            <Icon name="plus" className="size-4" />
            {t("admin.shops.new")}
          </Link>
        }
      />

      {flash ? <Alert tone={flashTone}>{t(flash)}</Alert> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statCards.map((card, index) => (
          <div
            key={card.label}
            className={cn(
              "card animate-fade-up p-4",
              index === 1 && "delay-1",
              index === 2 && "delay-2",
              index === 3 && "delay-3",
            )}
          >
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-xl",
                  card.tone === "wine" && "bg-wine-50 text-wine-600",
                  card.tone === "sage" && "bg-sage-100 text-sage-700",
                  card.tone === "sand" && "bg-sand-100 text-sand-500",
                  card.tone === "gold" && "bg-[#fbf4e4] text-gold-600",
                )}
              >
                <Icon name={card.icon} className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="price font-display text-2xl leading-none text-ink-900">
                  {formatNumber(card.value)}
                </p>
                <p className="mt-1 truncate text-[0.7rem] font-medium text-ink-400">
                  {card.label}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line-soft p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex flex-wrap items-center gap-1 rounded-full border border-line bg-cream-50/70 p-1">
            {TABS.map((item) => (
              <Link
                key={item}
                href={hrefForTab(item)}
                aria-current={tab === item ? "page" : undefined}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                  tab === item
                    ? "bg-surface text-wine-700 shadow-sm ring-1 ring-line"
                    : "text-ink-500 hover:text-wine-700",
                )}
              >
                {tabLabel[item]}
                {item === "all" ? (
                  <span className="ml-1 text-[0.65rem] text-ink-300">{stats.total}</span>
                ) : null}
              </Link>
            ))}
          </div>

          <form
            action={routes.shops}
            method="get"
            className="relative w-full sm:max-w-md"
          >
            {tab !== "all" ? <input type="hidden" name="tab" value={tab} /> : null}
            <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-ink-300">
              <Icon name="search" className="size-[1.05rem]" />
            </span>
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder={t("admin.shops.searchPlaceholder")}
              className="input h-11 pl-10 pr-24 text-sm"
              aria-label={t("common.search")}
            />
            <div className="absolute inset-y-1 right-1 flex items-center gap-1">
              {q ? (
                <Link
                  href={hrefForTab(tab)}
                  className="grid size-9 place-items-center rounded-full text-ink-400 hover:bg-cream-200 hover:text-ink-700"
                  aria-label={t("common.clear")}
                >
                  <Icon name="x" className="size-4" />
                </Link>
              ) : null}
              <button type="submit" className="btn btn-primary btn-sm h-9 px-3">
                {t("common.search")}
              </button>
            </div>
          </form>
        </div>

        {result.items.length === 0 ? (
          <EmptyState
            icon={q ? "search" : "store"}
            title={q ? t("admin.shops.searchEmpty") : t("admin.shops.empty")}
            description={q ? undefined : t("admin.shops.emptyHint")}
            action={
              q ? (
                <Link href={hrefForTab(tab)} className={buttonClass("secondary", "sm")}>
                  {t("common.clear")}
                </Link>
              ) : (
                <Link href={routes.shopNew} className={buttonClass("primary", "sm")}>
                  <Icon name="plus" className="size-4" />
                  {t("admin.shops.new")}
                </Link>
              )
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t("admin.shops.title")}</th>
                    <th>{t("common.status")}</th>
                    <th className="text-right">{t("admin.shops.products")}</th>
                    <th className="text-right">{t("admin.shops.orders")}</th>
                    <th className="text-right">{t("admin.shops.owners")}</th>
                    <th>{t("admin.shops.created")}</th>
                    <th aria-label={t("common.actions")} />
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((shop) => (
                    <tr key={shop.id}>
                      <td>
                        <Link
                          href={routes.shop(shop.id)}
                          className="group flex items-center gap-3 rounded-lg"
                        >
                          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-rose-200 to-sand-200 font-display text-sm font-semibold text-wine-800">
                            {shop.name.slice(0, 1).toUpperCase()}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-ink-900 group-hover:text-wine-700">
                              {shop.name}
                            </span>
                            <span
                              className="block truncate text-[0.7rem] text-ink-400"
                              dir="ltr"
                            >
                              {shop.slug}.{baseDomain}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <ShopStatusBadge
                          status={shop.status}
                          activeLabel={t("common.active")}
                          archivedLabel={t("common.archived")}
                        />
                      </td>
                      <td className="price text-right text-ink-700">
                        {formatNumber(shop.counts.products)}
                      </td>
                      <td className="price text-right text-ink-700">
                        {formatNumber(shop.counts.orders)}
                      </td>
                      <td className="price text-right text-ink-700">
                        {formatNumber(shop.counts.owners)}
                      </td>
                      <td className="whitespace-nowrap text-xs text-ink-500">
                        {formatDate(shop.createdAt, locale)}
                      </td>
                      <td className="text-right">
                        <Link
                          href={routes.shop(shop.id)}
                          className="inline-flex size-9 items-center justify-center rounded-full text-ink-400 transition hover:bg-wine-50 hover:text-wine-700"
                          aria-label={t("admin.shops.open")}
                        >
                          <Icon name="chevron-right" className="size-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-line-soft lg:hidden">
              {result.items.map((shop) => (
                <li key={shop.id}>
                  <Link
                    href={routes.shop(shop.id)}
                    className="block p-4 active:bg-cream-50"
                  >
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-rose-200 to-sand-200 font-display text-sm font-semibold text-wine-800">
                        {shop.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-ink-900">
                            {shop.name}
                          </p>
                          <ShopStatusBadge
                            status={shop.status}
                            activeLabel={t("common.active")}
                            archivedLabel={t("common.archived")}
                          />
                        </div>
                        <p
                          className="mt-0.5 truncate text-[0.7rem] text-ink-400"
                          dir="ltr"
                        >
                          {shop.slug}.{baseDomain}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7rem] text-ink-500">
                          <span>
                            {formatNumber(shop.counts.products)}{" "}
                            {t("admin.shops.products")}
                          </span>
                          <span>
                            {formatNumber(shop.counts.orders)} {t("admin.shops.orders")}
                          </span>
                          <span>
                            {formatNumber(shop.counts.owners)} {t("admin.shops.owners")}
                          </span>
                          <span className="text-ink-300">·</span>
                          <span>{formatDate(shop.createdAt, locale)}</span>
                        </div>
                      </div>
                      <Icon name="chevron-right" className="mt-2 size-4 text-ink-300" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <Pagination
        basePath={routes.shops}
        params={{ tab: tab === "all" ? undefined : tab, q: q || undefined }}
        page={result.page}
        pageCount={result.pageCount}
        labels={{
          previous: t("common.previous"),
          next: t("common.next"),
          page: t("common.page"),
          of: t("common.of"),
        }}
      />
    </div>
  );
}
