import type { Metadata } from "next";
import { requireShopOwner } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { hasMessage } from "@/i18n";
import type { MessageKey } from "@/i18n/messages/uz-Latn";
import { getTelegramStatus } from "@/lib/telegram/link";
import { getConfig } from "@/lib/config";
import { routes } from "@/lib/routes";
import { formatUzPhone } from "@/lib/phone";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { Icon } from "@/components/ui/icon";
import { OrderPhoneForm } from "@/components/dashboard/order-phone-form";
import { TelegramConnect } from "@/components/dashboard/telegram-connect";
import { InstallAppButton } from "@/components/dashboard/pwa";
import {
  createTelegramLinkAction,
  updateOrderPhoneAction,
} from "@/app/dashboard/profile/actions";

export const metadata: Metadata = { title: "Profil" };

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const access = await requireShopOwner();
  const { locale, t } = await getTranslation();
  const params = await searchParams;
  const telegram = await getTelegramStatus(access.session.userId);
  const config = getConfig();

  const flashKey = params.error || params.ok;
  const flash = hasMessage(flashKey) ? (flashKey as MessageKey) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("dashboard.title")}
        title={t("profile.title")}
        description={t("profile.subtitle")}
      />

      {flash ? <Alert tone={params.error ? "error" : "success"}>{t(flash)}</Alert> : null}

      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <section className="card overflow-hidden">
          <header className="flex items-center gap-3 border-b border-line-soft px-4 py-3.5 sm:px-5">
            <span className="grid size-9 place-items-center rounded-xl bg-wine-50 text-wine-700">
              <Icon name="user" className="size-4" />
            </span>
            <h2 className="font-display text-lg text-ink-900">{t("profile.account")}</h2>
          </header>
          <dl className="divide-y divide-line-soft">
            <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
              <dt className="text-xs text-ink-400">{t("profile.fullName")}</dt>
              <dd className="text-sm font-semibold text-ink-900">
                {access.session.user.fullName}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
              <dt className="text-xs text-ink-400">{t("profile.loginPhone")}</dt>
              <dd className="text-sm font-medium text-ink-800" dir="ltr">
                {formatUzPhone(access.session.user.phoneE164)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="card overflow-hidden">
          <header className="flex items-center gap-3 border-b border-line-soft px-4 py-3.5 sm:px-5">
            <span className="grid size-9 place-items-center rounded-xl bg-gold-200/40 text-gold-600">
              <Icon name="store" className="size-4" />
            </span>
            <h2 className="font-display text-lg text-ink-900">{t("profile.shopInfo")}</h2>
          </header>
          <dl className="divide-y divide-line-soft">
            <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
              <dt className="text-xs text-ink-400">{t("profile.shopName")}</dt>
              <dd className="min-w-0 truncate text-sm font-semibold text-ink-900">
                {access.shop.name}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
              <dt className="text-xs text-ink-400">{t("profile.subdomain")}</dt>
              <dd className="min-w-0 truncate text-xs font-medium" dir="ltr">
                <a
                  href="/"
                  target="_blank"
                  rel="noreferrer"
                  title={t("dashboard.viewStore")}
                  className="text-wine-700 underline-offset-2 hover:underline focus-visible:underline"
                >
                  {access.shop.slug}.{config.BASE_DOMAIN}
                </a>
              </dd>
            </div>
          </dl>
          <div className="border-t border-line-soft bg-cream-50/60 px-4 py-3 text-[0.7rem] leading-relaxed text-ink-400 sm:px-5">
            {t("profile.readOnly")}
          </div>
        </section>

        <section className="card p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-sage-100 text-sage-700">
              <Icon name="phone" className="size-4" />
            </span>
            <div>
              <h2 className="font-display text-lg leading-tight text-ink-900">
                {t("profile.orderPhone")}
              </h2>
              <p className="text-[0.68rem] text-ink-400">{t("profile.orderPhoneHint")}</p>
            </div>
          </div>
          <OrderPhoneForm
            initialPhone={access.shop.orderPhone}
            action={updateOrderPhoneAction}
            csrf={access.session.csrfToken}
            locale={locale}
          />
        </section>

        <section className="card p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-wine-50 text-wine-700">
              <Icon name="telegram" className="size-4" />
            </span>
            <div>
              <h2 className="font-display text-lg leading-tight text-ink-900">
                {t("profile.telegram")}
              </h2>
              <p className="text-[0.68rem] text-ink-400">
                {t("profile.telegramOrdersNote")}
              </p>
            </div>
          </div>
          <TelegramConnect
            connected={telegram.connected}
            telegramUserId={telegram.telegramUserId?.toString() ?? null}
            action={createTelegramLinkAction}
            csrf={access.session.csrfToken}
            locale={locale}
          />
        </section>

        <section className="card p-4 sm:p-5 lg:col-span-2">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-cream-200 text-wine-700">
                <Icon name="download" className="size-4" />
              </span>
              <div>
                <h2 className="font-display text-lg leading-tight text-ink-900">
                  {t("profile.installTitle")}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-500">
                  {t("profile.installHint")}
                </p>
                <ul className="mt-2 space-y-1 text-[0.7rem] text-ink-400">
                  <li className="flex gap-1.5">
                    <Icon
                      name="chevron-right"
                      className="mt-0.5 size-3 shrink-0 text-gold-500"
                    />
                    {t("profile.installAndroid")}
                  </li>
                  <li className="flex gap-1.5">
                    <Icon
                      name="chevron-right"
                      className="mt-0.5 size-3 shrink-0 text-gold-500"
                    />
                    {t("profile.installIos")}
                  </li>
                </ul>
              </div>
            </div>
            <InstallAppButton label={t("profile.installButton")} />
          </div>
        </section>
      </div>

      <p className="text-center text-[0.68rem] text-ink-300">
        <a
          href={routes.storefront}
          target="_blank"
          rel="noreferrer"
          className="hover:text-wine-600"
        >
          {access.shop.slug}.{config.BASE_DOMAIN}
        </a>
      </p>
    </div>
  );
}
