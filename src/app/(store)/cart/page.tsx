import type { Metadata } from "next";
import Link from "next/link";
import { requireActiveShop } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { routes } from "@/lib/routes";
import { CartView } from "@/components/store/cart-view";
import { Icon } from "@/components/ui/icon";

export const metadata: Metadata = { title: "Savat" };

export default async function CartPage() {
  const tenant = await requireActiveShop();
  const { locale, t } = await getTranslation();

  return (
    <div className="container-page pt-7 sm:pt-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{tenant.shop.name}</p>
          <h1 className="mt-2.5 font-display text-3xl text-ink-900 sm:text-4xl">
            {t("store.cartTitle")}
          </h1>
        </div>
        <Link href={routes.storefront} className="btn btn-secondary btn-sm">
          <Icon name="arrow-left" className="size-4" />
          {t("store.continueShopping")}
        </Link>
      </div>

      <div className="mt-6">
        <CartView
          shopId={tenant.shop.id}
          locale={locale}
          phonePlaceholder={t("auth.phonePlaceholder")}
        />
      </div>
    </div>
  );
}
