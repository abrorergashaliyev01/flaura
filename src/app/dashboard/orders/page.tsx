import type { Metadata } from "next";
import Link from "next/link";
import { requireShopOwner } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { countOrders, listOrders } from "@/lib/services/orders";
import { routes } from "@/lib/routes";
import { formatDateTime, formatUzs } from "@/lib/format";
import { formatUzPhone } from "@/lib/phone";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Buyurtmalar" };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const access = await requireShopOwner();
  const { locale, t } = await getTranslation();
  const params = await searchParams;
  const cursor =
    typeof params.cursor === "string" && UUID_RE.test(params.cursor)
      ? params.cursor
      : undefined;

  const [result, total] = await Promise.all([
    listOrders(access.shop.id, { cursor, take: 20 }),
    countOrders(access.shop.id),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("dashboard.title")}
        title={t("orders.title")}
        description={t("orders.subtitle")}
        actions={
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink-600">
            <Icon name="receipt" className="size-4 text-wine-500" />
            {total}
          </span>
        }
      />

      {result.items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="receipt"
            title={t("orders.empty")}
            description={t("orders.emptyHint")}
            action={
              <Link
                href={routes.dashboardProducts}
                className={buttonClass("secondary", "sm")}
              >
                {t("products.title")}
              </Link>
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {result.items.map((order, index) => (
            <Link
              key={order.id}
              href={routes.dashboardOrder(order.id)}
              className="card card-hover block overflow-hidden animate-fade-up"
              style={{ animationDelay: `${Math.min(index, 5) * 45}ms` }}
            >
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5">
                <div className="flex items-center gap-3 sm:w-48 sm:shrink-0">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-wine-50 text-wine-600">
                    <Icon name="receipt" className="size-[1.1rem]" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-semibold text-ink-900">
                      #{order.orderNumber}
                    </p>
                    <p className="mt-0.5 text-[0.68rem] text-ink-400">
                      {formatDateTime(order.createdAt, locale)}
                    </p>
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink-900">
                    {order.customerName}
                  </p>
                  <p
                    className="mt-0.5 flex items-center gap-1 text-xs text-ink-500"
                    dir="ltr"
                  >
                    <Icon name="phone" className="size-3 text-ink-300" />
                    <span>{formatUzPhone(order.customerPhone)}</span>
                  </p>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="text-left sm:text-right">
                    <p className="price font-display text-lg leading-none text-wine-800">
                      {formatUzs(order.totalUzs, locale)}
                    </p>
                    <p className="mt-1 text-[0.68rem] text-ink-400">
                      {order.items.length} {t("orders.itemCount")}
                    </p>
                  </div>
                  <span className="grid size-9 place-items-center rounded-full border border-line text-ink-400">
                    <Icon name="chevron-right" className="size-4" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {cursor || result.nextCursor ? (
        <div className="flex items-center justify-center gap-2 pt-1">
          {cursor ? (
            <Link
              href={routes.dashboardOrders}
              className={buttonClass("secondary", "sm")}
            >
              <Icon name="chevron-left" className="size-4" />
              {t("common.previous")}
            </Link>
          ) : null}
          {result.nextCursor ? (
            <Link
              href={`${routes.dashboardOrders}?cursor=${result.nextCursor}`}
              className={buttonClass("secondary", "sm")}
            >
              {t("orders.loadMore")}
              <Icon name="chevron-right" className="size-4" />
            </Link>
          ) : null}
        </div>
      ) : null}

      {result.items.length > 0 && !cursor && !result.nextCursor ? (
        <p className="text-center text-xs text-ink-400">{t("orders.noStatusNote")}</p>
      ) : null}
    </div>
  );
}
