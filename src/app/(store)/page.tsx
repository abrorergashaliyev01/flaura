import Link from "next/link";
import { requireActiveShop } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { countProducts, listProducts } from "@/lib/services/products";
import { routes } from "@/lib/routes";
import { mediaUrl } from "@/lib/media";
import { formatUzs } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { Icon } from "@/components/ui/icon";
import { buttonClass } from "@/components/ui/button";
import { ProductCard } from "@/components/store/product-card";

type SearchParams = {
  q?: string;
  min?: string;
  max?: string;
  page?: string;
};

const PAGE_SIZE = 16;

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

function parsePrice(value: string): bigint | undefined {
  if (!/^\d{1,15}$/.test(value)) return undefined;
  const parsed = BigInt(value);
  return parsed > 0n ? parsed : undefined;
}

export default async function StorefrontPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const tenant = await requireActiveShop();
  const shop = tenant.shop;
  const { locale, t } = await getTranslation();
  const params = await searchParams;

  const q = first(params.q).slice(0, 80);
  const minRaw = first(params.min);
  const maxRaw = first(params.max);
  const page = Math.max(1, Number.parseInt(first(params.page) || "1", 10) || 1);

  const result = await listProducts(shop.id, {
    q,
    minPrice: parsePrice(minRaw),
    maxPrice: parsePrice(maxRaw),
    page,
    pageSize: PAGE_SIZE,
  });

  const hasFilters = Boolean(q || minRaw || maxRaw);
  const narrowed = Boolean(q || minRaw || maxRaw);
  const totalAll = narrowed ? await countProducts(shop.id) : result.total;
  const countLabel = narrowed
    ? t("store.productCountFiltered", { count: result.total, total: totalAll })
    : t("store.productCount", { count: result.total });

  return (
    <div className="container-page pt-6 sm:pt-9">
      <h1 className="sr-only">{shop.name}</h1>

      <form
        action={routes.storefront}
        method="get"
        className="card grid grid-cols-2 gap-2.5 p-3 sm:gap-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_8rem_8rem_auto] lg:items-end"
      >
        <div className="col-span-2 lg:col-span-1">
          <label className="label text-xs sm:text-[0.8125rem]" htmlFor="store-search">
            {t("common.search")}
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-ink-300">
              <Icon name="search" className="size-4 sm:size-[1.05rem]" />
            </span>
            <input
              id="store-search"
              name="q"
              type="search"
              defaultValue={q}
              className="input h-10 min-h-10 pl-9 sm:h-11 sm:min-h-11 sm:pl-10"
              placeholder={t("store.searchPlaceholder")}
            />
          </div>
        </div>

        <div>
          <label className="label text-xs sm:text-[0.8125rem]" htmlFor="store-min">
            {t("store.minPrice")}
          </label>
          <input
            id="store-min"
            name="min"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            dir="ltr"
            defaultValue={minRaw}
            className="input h-10 min-h-10 text-right sm:h-11 sm:min-h-11"
            placeholder="0"
          />
        </div>

        <div>
          <label className="label text-xs sm:text-[0.8125rem]" htmlFor="store-max">
            {t("store.maxPrice")}
          </label>
          <input
            id="store-max"
            name="max"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            dir="ltr"
            defaultValue={maxRaw}
            className="input h-10 min-h-10 text-right sm:h-11 sm:min-h-11"
            placeholder="—"
          />
        </div>

        <div className="col-span-2 flex items-center gap-2 lg:col-span-1">
          <button
            type="submit"
            className={buttonClass("primary", "md", "h-10 flex-1 sm:h-11 lg:flex-none")}
          >
            <Icon name="sliders" className="size-4" />
            {t("common.apply")}
          </button>
          {hasFilters ? (
            <Link
              href={routes.storefront}
              className={buttonClass("ghost", "md", "h-10 sm:h-11")}
              aria-label={t("store.clearFilters")}
            >
              <Icon name="x" className="size-4" />
              <span className="lg:hidden">{t("store.clearFilters")}</span>
            </Link>
          ) : null}
        </div>
      </form>

      <p className="mt-5 text-sm text-ink-500">{countLabel}</p>

      {result.items.length === 0 ? (
        <div className="card mt-3">
          <EmptyState
            icon={hasFilters ? "search" : "flower"}
            title={hasFilters ? t("store.searchEmpty") : t("store.empty")}
            description={hasFilters ? undefined : t("store.emptyHint")}
            action={
              hasFilters ? (
                <Link href={routes.storefront} className={buttonClass("secondary", "sm")}>
                  {t("store.clearFilters")}
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
          {result.items.map((product, index) => (
            <ProductCard
              key={product.id}
              shopId={shop.id}
              index={index}
              product={{
                id: product.id,
                name: product.name,
                imageAlt: t("a11y.productImage", { name: product.name }),
                priceLabel: formatUzs(product.priceUzs, locale),
                detail:
                  product.sellUnit === "BUKET"
                    ? t("store.flowersInBouquet", { count: product.flowerCount })
                    : t("store.stemsInUnit", { count: product.flowerCount }),
                images: product.images.map((image) => ({
                  id: image.id,
                  url: mediaUrl(image.storageKey),
                })),
              }}
              labels={{
                view: t("common.view"),
                add: t("store.addToCart"),
                added: t("store.addedShort"),
                imageNumber: t("a11y.imageNumber"),
                previous: t("common.previous"),
                next: t("common.next"),
              }}
            />
          ))}
        </div>
      )}

      <Pagination
        basePath={routes.storefront}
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
