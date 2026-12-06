import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireShopOwner } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { getOrder } from "@/lib/services/orders";
import { routes } from "@/lib/routes";
import { formatDateTime, formatUzs } from "@/lib/format";
import { formatUzPhone, telHref } from "@/lib/phone";
import { PageHeader } from "@/components/ui/page-header";
import { Icon } from "@/components/ui/icon";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Buyurtma" };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  if (!UUID_RE.test(orderId)) notFound();

  const access = await requireShopOwner();
  const order = await getOrder(access.shop.id, orderId);
  if (!order) notFound();

  const { locale, t } = await getTranslation();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("orders.title")}
        title={`#${order.orderNumber}`}
        description={formatDateTime(order.createdAt, locale)}
        actions={
          <Link href={routes.dashboardOrders} className={buttonClass("secondary", "sm")}>
            <Icon name="arrow-left" className="size-4" />
            {t("orders.back")}
          </Link>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-4">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line-soft px-4 py-3.5 sm:px-5">
              <h2 className="font-display text-lg text-ink-900">{t("orders.items")}</h2>
              <span className="badge badge-wine">
                {order.items.length} {t("orders.itemCount")}
              </span>
            </div>

            <div className="hidden sm:block">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t("orders.itemName")}</th>
                    <th>{t("orders.unit")}</th>
                    <th className="text-right">{t("orders.unitPrice")}</th>
                    <th className="text-right">{t("orders.qty")}</th>
                    <th className="text-right">{t("orders.lineTotal")}</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <p className="font-semibold text-ink-900">
                          {item.productNameSnapshot}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-400">
                          {item.sellUnitSnapshot === "BUKET"
                            ? `${t("products.unitBuket")} · ${t(
                                "store.flowersInBouquet",
                                {
                                  count: item.flowerCountSnapshot,
                                },
                              )}`
                            : t("products.unitDona")}
                        </p>
                        <Link
                          href={routes.dashboardOrderItem(order.id, item.id)}
                          className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-wine-700 hover:underline"
                        >
                          <Icon name="eye" className="size-3.5" />
                          {t("orders.viewItem")}
                        </Link>
                      </td>
                      <td className="text-xs text-ink-500">
                        {item.sellUnitSnapshot === "BUKET"
                          ? t("products.unitBuket")
                          : t("products.unitDona")}
                      </td>
                      <td className="price text-right text-ink-700">
                        {formatUzs(item.unitPriceUzs, locale)}
                      </td>
                      <td className="text-right font-semibold text-ink-900">
                        {item.quantity}
                      </td>
                      <td className="price text-right font-semibold text-wine-800">
                        {formatUzs(item.lineTotalUzs, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-line-soft sm:hidden">
              {order.items.map((item) => (
                <div key={item.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-ink-900">
                      {item.productNameSnapshot}
                    </p>
                    <p className="price shrink-0 text-sm font-semibold text-wine-800">
                      {formatUzs(item.lineTotalUzs, locale)}
                    </p>
                  </div>
                  <p className="text-xs text-ink-400">
                    {item.sellUnitSnapshot === "BUKET"
                      ? `${t("products.unitBuket")} · ${t("store.flowersInBouquet", {
                          count: item.flowerCountSnapshot,
                        })}`
                      : t("products.unitDona")}
                  </p>
                  <p className="price text-xs text-ink-500">
                    {formatUzs(item.unitPriceUzs, locale)} × {item.quantity}
                  </p>
                  <Link
                    href={routes.dashboardOrderItem(order.id, item.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-wine-700 hover:underline"
                  >
                    <Icon name="eye" className="size-3.5" />
                    {t("orders.viewItem")}
                  </Link>
                </div>
              ))}
            </div>
          </div>

          <p className="flex items-start gap-2 rounded-xl border border-gold-200 bg-gold-200/25 px-3.5 py-3 text-xs leading-relaxed text-gold-600">
            <Icon name="info" className="mt-0.5 size-4 shrink-0" />
            {t("orders.snapshotNote")}
          </p>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20">
          <div className="card p-4 sm:p-5">
            <p className="eyebrow">{t("orders.customer")}</p>
            <p className="mt-2.5 text-base font-semibold text-ink-900">
              {order.customerName}
            </p>
            <p className="mt-1 text-sm text-ink-500" dir="ltr">
              {formatUzPhone(order.customerPhone)}
            </p>
            <a
              href={telHref(order.customerPhone)}
              className={buttonClass("primary", "sm", "mt-4 w-full")}
            >
              <Icon name="phone" className="size-4" />
              {t("orders.callCustomer")}
            </a>
          </div>

          <div className="card overflow-hidden">
            <div className="space-y-3 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-ink-500">{t("orders.number")}</span>
                <span className="font-mono text-xs font-semibold text-ink-900">
                  #{order.orderNumber}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-ink-500">{t("orders.createdAt")}</span>
                <span className="text-right text-xs text-ink-700">
                  {formatDateTime(order.createdAt, locale)}
                </span>
              </div>
              <div className="paper-divider" />
              <div className="flex items-end justify-between gap-3">
                <span className="text-sm font-semibold text-ink-700">
                  {t("orders.orderTotal")}
                </span>
                <span className="price font-display text-2xl leading-none text-wine-800">
                  {formatUzs(order.totalUzs, locale)}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
