import type { Metadata } from "next";
import Link from "next/link";
import { requireShopOwner } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { routes } from "@/lib/routes";
import { PageHeader } from "@/components/ui/page-header";
import { ProductForm } from "@/components/dashboard/product-form";
import { createProductAction } from "@/app/dashboard/products/actions";
import { Icon } from "@/components/ui/icon";

export const metadata: Metadata = { title: "Yangi mahsulot" };

export default async function NewProductPage() {
  const access = await requireShopOwner();
  const { locale, t } = await getTranslation();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("dashboard.nav.products")}
        title={t("products.formNewTitle")}
        description={t("products.subtitle")}
        actions={
          <Link href={routes.dashboardProducts} className="btn btn-ghost btn-sm">
            <Icon name="arrow-left" className="size-4" />
            {t("products.title")}
          </Link>
        }
      />
      <div className="mx-auto w-full max-w-4xl">
        <ProductForm
          mode="create"
          action={createProductAction}
          csrf={access.session.csrfToken}
          locale={locale}
        />
      </div>
    </div>
  );
}
