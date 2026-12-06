import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslation } from "@/i18n/server";
import { getAdminShop } from "@/lib/services/shops";
import { getShopHistory } from "@/lib/services/orders";
import { routes } from "@/lib/routes";
import { formatDate, formatUzs } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ShopStatusBadge } from "@/components/admin/status-badge";
import { Icon } from "@/components/ui/icon";

export const metadata: Metadata = { title: "Do'kon tarixi" };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function ShopHistoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const shop = await getAdminShop(id);
  if (!shop) notFound();

  const [{ locale, t }, history] = await Promise.all([
    getTranslation(),
    getShopHistory(id),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link href={routes.shop(id)} className="btn btn-ghost btn-sm -ml-2 mb-3">
          <Icon name="arrow-left" className="size-4" />
          {shop.name}
        </Link>
        <PageHeader
          eyebrow={t("admin.shop.history")}
          title={t("admin.shop.historyTitle")}
          description={t("admin.shop.historySubtitle")}
          actions={
            <ShopStatusBadge
              status={shop.status}
              activeLabel={t("admin.shop.statusActive")}
              archivedLabel={t("admin.shop.statusArchived")}
            />
          }
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="card flex items-center gap-3 p-4">
          <span className="grid size-10 place-items-center rounded-xl bg-wine-50 text-wine-600">
            <Icon name="flower" className="size-5" />
          </span>
          <div>
            <p className="price font-display text-2xl leading-none text-ink-900">
              {history.counts.products}
            </p>
            <p className="mt-1 text-[0.7rem] text-ink-400">
              {t("admin.shop.historyProducts")}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="grid size-10 place-items-center rounded-xl bg-[#fbf4e4] text-gold-600">
            <Icon name="receipt" className="size-5" />
          </span>
          <div>
            <p className="price font-display text-2xl leading-none text-ink-900">
              {history.counts.orders}
            </p>
            <p className="mt-1 text-[0.7rem] text-ink-400">
              {t("admin.shop.historyOrders")}
            </p>
          </div>
        </div>
      </div>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-line-soft bg-cream-50/60 px-5 py-4 sm:px-6">
          <h2 className="flex items-center gap-2 font-display text-xl text-ink-900">
            <Icon name="flower" className="size-5 text-wine-600" />
            {t("admin.shop.historyProducts")}
          </h2>
          <span className="text-xs text-ink-400">{history.counts.products}</span>
        </div>
        {history.products.length === 0 ? (
          <EmptyState compact icon="flower" title={t("admin.shop.historyEmpty")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("common.name")}</th>
                  <th>{t("products.sellUnit")}</th>
                  <th className="text-right">{t("common.price")}</th>
                  <th>{t("common.date")}</th>
                </tr>
              </thead>
              <tbody>
                {history.products.map((product) => (
                  <tr key={product.id}>
                    <td className="font-medium text-ink-900">{product.name}</td>
                    <td className="text-xs text-ink-500">
                      {product.sellUnit === "BUKET"
                        ? t("products.unitBuket")
                        : t("products.unitDona")}
                    </td>
                    <td className="price whitespace-nowrap text-right text-ink-800">
                      {formatUzs(product.priceUzs, locale)}
                    </td>
                    <td className="whitespace-nowrap text-xs text-ink-500">
                      {formatDate(product.createdAt, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-line-soft bg-cream-50/60 px-5 py-4 sm:px-6">
          <h2 className="flex items-center gap-2 font-display text-xl text-ink-900">
            <Icon name="receipt" className="size-5 text-wine-600" />
            {t("admin.shop.historyOrders")}
          </h2>
          <span className="text-xs text-ink-400">{history.counts.orders}</span>
        </div>
        {history.orders.length === 0 ? (
          <EmptyState compact icon="receipt" title={t("admin.shop.historyEmpty")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("orders.number")}</th>
                  <th>{t("orders.customer")}</th>
                  <th className="text-right">{t("orders.items")}</th>
                  <th className="text-right">{t("common.total")}</th>
                  <th>{t("common.date")}</th>
                </tr>
              </thead>
              <tbody>
                {history.orders.map((order) => (
                  <tr key={order.id}>
                    <td className="whitespace-nowrap font-mono text-xs font-medium text-ink-900">
                      #{order.orderNumber}
                    </td>
                    <td className="text-ink-700">{order.customerName}</td>
                    <td className="price text-right text-ink-700">{order.itemCount}</td>
                    <td className="price whitespace-nowrap text-right font-medium text-ink-900">
                      {formatUzs(order.totalUzs, locale)}
                    </td>
                    <td className="whitespace-nowrap text-xs text-ink-500">
                      {formatDate(order.createdAt, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
