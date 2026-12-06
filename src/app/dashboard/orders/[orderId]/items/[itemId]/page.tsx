import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireShopOwner } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { getOrderItem } from "@/lib/services/orders";
import { routes } from "@/lib/routes";
import { mediaUrl } from "@/lib/media";
import { formatDateTime, formatUzs } from "@/lib/format";
import { Icon } from "@/components/ui/icon";
import { buttonClass } from "@/components/ui/button";
import { ProductGallery } from "@/components/store/product-gallery";

export const metadata: Metadata = { title: "Buyurtma mahsuloti" };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Read-only view of a single ordered flower. It mirrors the storefront product
 * page so the owner can recognise exactly what was ordered, but it never shows
 * edit or delete actions: the page is opened from an order and only describes
 * the purchase.
 */
export default async function OrderItemPage({
  params,
}: {
  params: Promise<{ orderId: string; itemId: string }>;
}) {
  const { orderId, itemId } = await params;
  if (!UUID_RE.test(orderId) || !UUID_RE.test(itemId)) notFound();

  const access = await requireShopOwner();
  const detail = await getOrderItem(access.shop.id, orderId, itemId);
  if (!detail) notFound();

  const { locale, t } = await getTranslation();
  const { item, product } = detail;
  const isBuket = item.sellUnitSnapshot === "BUKET";
  const images =
    product?.images.map((image) => ({
      id: image.id,
      url: mediaUrl(image.storageKey),
    })) ?? [];

  return (
    <div className="space-y-5">
      <nav
        className="flex items-center gap-2 text-xs text-ink-400"
        aria-label={t("common.back")}
      >
        <Link
          href={routes.dashboardOrder(detail.orderId)}
          className="inline-flex shrink-0 items-center gap-1.5 hover:text-wine-700"
        >
          <Icon name="arrow-left" className="size-4" />
          {t("orders.backToOrder")}
        </Link>
        <span className="text-ink-300">/</span>
        <span className="shrink-0 font-mono">#{detail.orderNumber}</span>
        <span className="text-ink-300">/</span>
        <span className="truncate text-ink-600">{item.productNameSnapshot}</span>
      </nav>

      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
        {images.length > 0 ? (
          <ProductGallery
            images={images}
            alt={t("a11y.productImage", { name: item.productNameSnapshot })}
            labels={{
              previous: t("common.previous"),
              next: t("common.next"),
              imageNumber: t("a11y.imageNumber"),
            }}
          />
        ) : (
          <div className="product-media grid aspect-[4/5] place-items-center overflow-hidden rounded-[1.75rem] border border-line bg-cream-200 text-ink-300">
            <Icon name="image" className="size-10" />
          </div>
        )}

        <div className="lg:pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-wine">
              {isBuket ? t("products.unitBuket") : t("products.unitDona")}
            </span>
            {isBuket ? (
              <span className="badge badge-gold">
                {t("store.flowersInBouquet", { count: item.flowerCountSnapshot })}
              </span>
            ) : null}
          </div>

          <h1 className="mt-4 font-display text-3xl leading-tight text-ink-900 sm:text-[2.4rem]">
            {item.productNameSnapshot}
          </h1>

          <p className="price mt-5 font-display text-3xl leading-none text-wine-800 sm:text-4xl">
            {formatUzs(item.unitPriceUzs, locale)}
          </p>
          <p className="mt-1 text-xs text-ink-400">{t("orders.orderedUnitPrice")}</p>

          <div className="card mt-7 p-4 sm:p-5">
            <p className="eyebrow">{t("orders.detailTitle")}</p>
            <div className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-ink-500">{t("orders.number")}</span>
                <Link
                  href={routes.dashboardOrder(detail.orderId)}
                  className="font-mono text-xs font-semibold text-wine-700 hover:underline"
                >
                  #{detail.orderNumber}
                </Link>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-ink-500">{t("orders.createdAt")}</span>
                <span className="text-right text-xs text-ink-700">
                  {formatDateTime(detail.createdAt, locale)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-ink-500">{t("orders.qty")}</span>
                <span className="font-semibold text-ink-900">{item.quantity}</span>
              </div>
              <div className="paper-divider" />
              <div className="flex items-end justify-between gap-3">
                <span className="text-sm font-semibold text-ink-700">
                  {t("orders.lineTotal")}
                </span>
                <span className="price font-display text-2xl leading-none text-wine-800">
                  {formatUzs(item.lineTotalUzs, locale)}
                </span>
              </div>
            </div>
            <Link
              href={routes.dashboardOrder(detail.orderId)}
              className={buttonClass("secondary", "sm", "mt-4 w-full")}
            >
              <Icon name="receipt" className="size-4" />
              {t("orders.backToOrder")}
            </Link>
          </div>

          {product?.description ? (
            <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-ink-600">
              {product.description}
            </p>
          ) : null}

          {!product ? (
            <p className="mt-5 flex items-start gap-2 rounded-xl border border-gold-200 bg-gold-200/25 px-3.5 py-3 text-xs leading-relaxed text-gold-600">
              <Icon name="info" className="mt-0.5 size-4 shrink-0" />
              {t("orders.productRemoved")}
            </p>
          ) : null}

          <p className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-cream-50 px-3.5 py-3 text-xs leading-relaxed text-ink-400">
            <Icon name="info" className="mt-0.5 size-4 shrink-0" />
            {t("orders.snapshotNote")}
          </p>
        </div>
      </div>
    </div>
  );
}
