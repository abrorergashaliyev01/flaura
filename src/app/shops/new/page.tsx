import type { Metadata } from "next";
import Link from "next/link";
import { requireSuperadmin } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { getConfig } from "@/lib/config";
import { routes } from "@/lib/routes";
import { PageHeader } from "@/components/ui/page-header";
import { ShopForm } from "@/components/admin/shop-form";
import { createShopAction } from "@/app/shops/actions";
import { Icon } from "@/components/ui/icon";

export const metadata: Metadata = { title: "Yangi do'kon" };

export default async function NewShopPage() {
  const { session } = await requireSuperadmin();
  const { locale, t } = await getTranslation();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("admin.nav.shops")}
        title={t("admin.shop.newTitle")}
        description={t("admin.shops.subtitle")}
        actions={
          <Link href={routes.shops} className="btn btn-ghost btn-sm">
            <Icon name="arrow-left" className="size-4" />
            {t("admin.shop.backToList")}
          </Link>
        }
      />
      <div className="mx-auto w-full max-w-4xl">
        <ShopForm
          mode="create"
          action={createShopAction}
          csrf={session.csrfToken}
          baseDomain={getConfig().BASE_DOMAIN}
          locale={locale}
        />
      </div>
    </div>
  );
}
