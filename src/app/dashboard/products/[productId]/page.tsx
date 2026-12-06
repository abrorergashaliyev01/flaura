import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireShopOwner } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { getProduct } from "@/lib/services/products";
import { routes } from "@/lib/routes";
import { mediaUrl } from "@/lib/media";
import { formatUzs } from "@/lib/format";
import { Icon } from "@/components/ui/icon";
import { buttonClass } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { ProductGallery } from "@/components/store/product-gallery";
import { deleteProductAction } from "@/app/dashboard/products/actions";

export const metadata: Metadata = { title: "Mahsulot" };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const { productId } = await params;
  if (!UUID_RE.test(productId)) notFound();

  const access = await requireShopOwner();
  const product = await getProduct(access.shop.id, productId);
  if (!product) notFound();

  const { locale, t } = await getTranslation();
  const isBuket = product.sellUnit === "BUKET";

  return (
    <div className="space-y-5">
      <nav
        className="flex items-center gap-2 text-xs text-ink-400"
        aria-label={t("common.back")}
      >
        <Link
          href={routes.dashboardProducts}
          className="inline-flex items-center gap-1.5 hover:text-wine-700"
        >
          <Icon name="arrow-left" className="size-4" />
          {t("products.title")}
        </Link>
        <span className="text-ink-300">/</span>
        <span className="truncate text-ink-600">{product.name}</span>
      </nav>

      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
        <ProductGallery
          images={product.images.map((image) => ({
            id: image.id,
            url: mediaUrl(image.storageKey),
          }))}
          alt={t("a11y.productImage", { name: product.name })}
          labels={{
            previous: t("common.previous"),
            next: t("common.next"),
            imageNumber: t("a11y.imageNumber"),
          }}
        />

        <div className="lg:pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-wine">
              {isBuket ? t("products.unitBuket") : t("products.unitDona")}
            </span>
            {isBuket ? (
              <span className="badge badge-gold">
                {t("store.flowersInBouquet", { count: product.flowerCount })}
              </span>
            ) : null}
          </div>

          <h1 className="mt-4 font-display text-3xl leading-tight text-ink-900 sm:text-[2.4rem]">
            {product.name}
          </h1>

          <p className="price mt-5 font-display text-3xl leading-none text-wine-800 sm:text-4xl">
            {formatUzs(product.priceUzs, locale)}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-2">
            <Link
              href={routes.dashboardProductEdit(product.id)}
              className={buttonClass("primary", "md")}
            >
              <Icon name="pencil" className="size-4" />
              {t("common.edit")}
            </Link>
            <ConfirmAction
              action={deleteProductAction}
              fields={{ csrf: access.session.csrfToken, productId: product.id }}
              title={t("products.deleteConfirmTitle")}
              description={t("products.deleteConfirmText")}
              confirmLabel={t("common.delete")}
              cancelLabel={t("common.cancel")}
              triggerLabel={t("common.delete")}
              triggerIcon="trash"
              triggerVariant="secondary"
              triggerClassName="text-[#9b2c22] hover:bg-[#fff0ed]"
              pendingText={t("common.saving")}
            />
          </div>

          {product.description ? (
            <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-ink-600">
              {product.description}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
