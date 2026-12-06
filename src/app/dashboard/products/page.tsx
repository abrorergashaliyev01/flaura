import type { Metadata } from "next";
import Link from "next/link";
import { requireShopOwner } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { hasMessage } from "@/i18n";
import type { MessageKey } from "@/i18n/messages/uz-Latn";
import { listProducts } from "@/lib/services/products";
import { routes } from "@/lib/routes";
import { mediaUrl } from "@/lib/media";
import { formatUzs } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { QrDialog } from "@/components/dashboard/qr-dialog";
import { OwnerProductCard } from "@/components/dashboard/owner-product-card";
import { Icon } from "@/components/ui/icon";
import { buttonClass } from "@/components/ui/button";
import { deleteProductAction } from "@/app/dashboard/products/actions";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Gullar" };

type SearchParams = {
  q?: string;
  min?: string;
  max?: string;
  page?: string;
  ok?: string;
  error?: string;
};

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

function parsePrice(value: string): bigint | undefined {
  if (!/^\d{1,15}$/.test(value)) return undefined;
  const parsed = BigInt(value);
  return parsed > 0n ? parsed : undefined;
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const access = await requireShopOwner();
  const { locale, t } = await getTranslation();
  const params = await searchParams;

  const q = first(params.q).slice(0, 80);
  const minRaw = first(params.min);
  const maxRaw = first(params.max);
  const page = Math.max(1, Number.parseInt(first(params.page) || "1", 10) || 1);

  const result = await listProducts(access.shop.id, {
    q,
    minPrice: parsePrice(minRaw),
    maxPrice: parsePrice(maxRaw),
    page,
  });

  const flashKey = first(params.error) || first(params.ok);
  const flash = hasMessage(flashKey) ? (flashKey as MessageKey) : null;
  const flashTone = first(params.error) ? "error" : "success";
  const hasFilters = Boolean(q || minRaw || maxRaw);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("dashboard.title")}
        title={t("products.title")}
        description={t("products.subtitle")}
        actions={
          <>
            <QrDialog
              label={t("qr.generate")}
              title={t("qr.title")}
              description={t("qr.description")}
              hint={t("qr.previewHint")}
              downloadLabel={t("qr.download")}
              cancelLabel={t("qr.cancel")}
              closeLabel={t("common.close")}
              previewAlt={t("qr.a11y")}
            />
            <Link href={routes.dashboardProductNew} className={buttonClass("primary")}>
              <Icon name="plus" className="size-4" />
              {t("products.add")}
            </Link>
          </>
        }
      />

      {flash ? <Alert tone={flashTone}>{t(flash)}</Alert> : null}

      <form
        action={routes.dashboardProducts}
        method="get"
        className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_9rem_9rem_auto] lg:items-end"
      >
        <div className="sm:col-span-2 lg:col-span-1">
          <label className="label" htmlFor="product-search">
            {t("common.search")}
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-ink-300">
              <Icon name="search" className="size-[1.05rem]" />
            </span>
            <input
              id="product-search"
              name="q"
              type="search"
              defaultValue={q}
              className="input h-11 pl-10"
              placeholder={t("products.searchPlaceholder")}
            />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="product-min">
            {t("products.minPrice")}
          </label>
          <input
            id="product-min"
            name="min"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            dir="ltr"
            defaultValue={minRaw}
            className="input h-11 text-right"
            placeholder="0"
          />
        </div>

        <div>
          <label className="label" htmlFor="product-max">
            {t("products.maxPrice")}
          </label>
          <input
            id="product-max"
            name="max"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            dir="ltr"
            defaultValue={maxRaw}
            className="input h-11 text-right"
            placeholder="—"
          />
        </div>

        <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-1">
          <button
            type="submit"
            className={buttonClass("primary", "md", "h-11 flex-1 lg:flex-none")}
          >
            <Icon name="sliders" className="size-4" />
            {t("common.apply")}
          </button>
          {hasFilters ? (
            <Link
              href={routes.dashboardProducts}
              className={cn(buttonClass("ghost", "md"), "h-11")}
              aria-label={t("common.clear")}
            >
              <Icon name="x" className="size-4" />
              <span className="lg:hidden">{t("common.clear")}</span>
            </Link>
          ) : null}
        </div>
      </form>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-ink-400">
          {result.total} {t("products.count")}
        </p>
      </div>

      {result.items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={hasFilters ? "search" : "flower"}
            title={hasFilters ? t("products.searchEmpty") : t("products.empty")}
            description={hasFilters ? undefined : t("products.emptyHint")}
            action={
              hasFilters ? (
                <Link
                  href={routes.dashboardProducts}
                  className={buttonClass("secondary", "sm")}
                >
                  {t("common.clear")}
                </Link>
              ) : (
                <Link
                  href={routes.dashboardProductNew}
                  className={buttonClass("primary", "sm")}
                >
                  <Icon name="plus" className="size-4" />
                  {t("products.add")}
                </Link>
              )
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
          {result.items.map((product, index) => (
            <OwnerProductCard
              key={product.id}
              index={index}
              deleteAction={deleteProductAction}
              csrf={access.session.csrfToken}
              product={{
                id: product.id,
                name: product.name,
                detail:
                  product.sellUnit === "BUKET"
                    ? t("store.flowersInBouquet", { count: product.flowerCount })
                    : t("products.unitDona"),
                priceLabel: formatUzs(product.priceUzs, locale),
                unitLabel:
                  product.sellUnit === "BUKET"
                    ? t("products.unitBuket")
                    : t("products.unitDona"),
                imageAlt: t("products.cardImageAlt", { name: product.name }),
                imageCountLabel:
                  product.images.length > 1
                    ? `${product.images.length} ${t("products.images")}`
                    : null,
                images: product.images.map((image) => ({
                  id: image.id,
                  url: mediaUrl(image.storageKey),
                })),
              }}
              labels={{
                view: t("products.view"),
                edit: t("common.edit"),
                deleteTitle: t("products.deleteConfirmTitle"),
                deleteDescription: t("products.deleteConfirmText"),
                deleteConfirm: t("common.delete"),
                cancel: t("common.cancel"),
                pending: t("common.saving"),
                deleteLabel: t("common.delete"),
                previous: t("common.previous"),
                next: t("common.next"),
                imageNumber: t("a11y.imageNumber"),
              }}
            />
          ))}
        </div>
      )}

      <Pagination
        basePath={routes.dashboardProducts}
        params={{
          q: q || undefined,
          min: minRaw || undefined,
          max: maxRaw || undefined,
        }}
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
