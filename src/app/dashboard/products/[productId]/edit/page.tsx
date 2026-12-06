import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireShopOwner } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { getProduct } from "@/lib/services/products";
import { routes } from "@/lib/routes";
import { mediaUrl } from "@/lib/media";
import { PageHeader } from "@/components/ui/page-header";
import { ProductForm } from "@/components/dashboard/product-form";
import { updateProductAction } from "@/app/dashboard/products/actions";
import { Icon } from "@/components/ui/icon";

export const metadata: Metadata = { title: "Mahsulotni tahrirlash" };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function EditProductPage({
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("dashboard.nav.products")}
        title={t("products.formEditTitle")}
        description={product.name}
        actions={
          <Link href={routes.dashboardProducts} className="btn btn-ghost btn-sm">
            <Icon name="arrow-left" className="size-4" />
            {t("products.title")}
          </Link>
        }
      />
      <div className="mx-auto w-full max-w-4xl">
        <ProductForm
          mode="edit"
          action={updateProductAction}
          csrf={access.session.csrfToken}
          locale={locale}
          initial={{
            id: product.id,
            name: product.name,
            description: product.description,
            sellUnit: product.sellUnit,
            flowerCount: product.flowerCount,
            priceUzs: product.priceUzs.toString(),
          }}
          existingImages={product.images.map((image) => ({
            id: image.id,
            url: mediaUrl(image.storageKey),
          }))}
        />
      </div>
    </div>
  );
}
