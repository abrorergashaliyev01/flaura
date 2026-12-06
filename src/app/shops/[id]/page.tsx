import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSuperadmin } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { hasMessage } from "@/i18n";
import type { MessageKey } from "@/i18n/messages/uz-Latn";
import { getAdminShop, getShopSlugHistory } from "@/lib/services/shops";
import { getConfig, shopUrl } from "@/lib/config";
import { routes } from "@/lib/routes";
import { formatDate, formatNumber } from "@/lib/format";
import { formatUzPhone } from "@/lib/phone";
import { initials } from "@/lib/initials";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { ShopStatusBadge } from "@/components/admin/status-badge";
import { ShopForm } from "@/components/admin/shop-form";
import { AddOwnerForm, ResetOwnerPassword } from "@/components/admin/owner-forms";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Icon } from "@/components/ui/icon";
import { buttonClass } from "@/components/ui/button";
import {
  updateShopAction,
  addOwnerAction,
  removeOwnerAction,
  resetOwnerPasswordAction,
  archiveShopAction,
  reactivateShopAction,
} from "@/app/shops/actions";

export const metadata: Metadata = { title: "Do'kon" };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function ShopDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const shop = await getAdminShop(id);
  if (!shop) notFound();

  const [{ session }, { locale, t }, slugs, query] = await Promise.all([
    requireSuperadmin(),
    getTranslation(),
    getShopSlugHistory(id),
    searchParams,
  ]);

  const flashKey = query.error || query.ok;
  const flash = hasMessage(flashKey) ? (flashKey as MessageKey) : null;
  const flashTone = query.error ? "error" : "success";
  const isActive = shop.status === "ACTIVE";
  const canonicalUrl = shopUrl(shop.slug);
  const activeOwners = shop.owners.filter((owner) => owner.isActive);
  const oldSlugs = slugs.filter((slug) => slug !== shop.slug);
  const baseDomain = getConfig().BASE_DOMAIN;

  return (
    <div className="space-y-6">
      <div>
        <Link href={routes.shops} className="btn btn-ghost btn-sm -ml-2 mb-3">
          <Icon name="arrow-left" className="size-4" />
          {t("admin.shop.backToList")}
        </Link>
        <PageHeader
          eyebrow={t("admin.nav.shops")}
          title={shop.name}
          description={canonicalUrl.replace(/^https?:\/\//, "")}
          actions={
            <>
              <Link
                href={routes.shopHistory(shop.id)}
                className={buttonClass("secondary")}
              >
                <Icon name="clock" className="size-4" />
                {t("admin.shop.history")}
              </Link>
              {isActive ? (
                <a
                  href={canonicalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClass("primary")}
                >
                  <Icon name="external" className="size-4" />
                  {t("admin.shop.visitStore")}
                </a>
              ) : null}
            </>
          }
        />
      </div>

      {flash ? <Alert tone={flashTone}>{t(flash)}</Alert> : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          <ShopForm
            mode="edit"
            action={updateShopAction}
            csrf={session.csrfToken}
            baseDomain={baseDomain}
            initial={{
              id: shop.id,
              name: shop.name,
              slug: shop.slug,
              address: shop.address,
              orderPhone: shop.orderPhone,
            }}
            locale={locale}
          />

          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft bg-cream-50/60 px-5 py-4 sm:px-6">
              <div>
                <h2 className="font-display text-xl text-ink-900">
                  {t("admin.shop.owners")}
                </h2>
                <p className="mt-1 text-xs text-ink-500">
                  {t("admin.shop.activeOwners")}: {formatNumber(activeOwners.length)}
                </p>
              </div>
            </div>

            {shop.owners.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-ink-500 sm:px-6">
                {t("admin.shop.ownersEmpty")}
              </div>
            ) : (
              <ul className="divide-y divide-line-soft">
                {shop.owners.map((owner) => (
                  <li key={owner.membershipId} className="p-5 sm:px-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-rose-200 to-sand-200 text-xs font-bold text-wine-800">
                        {initials(owner.fullName)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-ink-900">
                            {owner.fullName}
                          </p>
                          {owner.isActive ? (
                            <span className="badge badge-active">
                              {t("common.active")}
                            </span>
                          ) : (
                            <span className="badge badge-archived">
                              {t("admin.shop.ownerInactive")}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-ink-500" dir="ltr">
                          {formatUzPhone(owner.phoneE164)}
                        </p>
                        <p className="mt-0.5 text-[0.68rem] text-ink-400">
                          {t("admin.shop.ownerSince")}:{" "}
                          {formatDate(owner.joinedAt, locale)}
                        </p>
                      </div>

                      {owner.isActive ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <ResetOwnerPassword
                            action={resetOwnerPasswordAction}
                            csrf={session.csrfToken}
                            shopId={shop.id}
                            userId={owner.userId}
                            ownerName={owner.fullName}
                            locale={locale}
                          />
                          {activeOwners.length > 1 ? (
                            <ConfirmAction
                              action={removeOwnerAction}
                              fields={{
                                csrf: session.csrfToken,
                                shopId: shop.id,
                                userId: owner.userId,
                              }}
                              title={t("admin.shop.removeOwner")}
                              description={t("admin.shop.removeOwnerConfirm")}
                              confirmLabel={t("common.confirm")}
                              cancelLabel={t("common.cancel")}
                              triggerLabel={t("admin.shop.removeOwner")}
                              triggerIcon="trash"
                              triggerVariant="ghost"
                              triggerClassName="btn-sm text-[#9b2c22] hover:bg-[#fff0ed]"
                              pendingText={t("common.saving")}
                            />
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-line-soft bg-cream-50/40 p-5 sm:p-6">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-800">
                <Icon name="plus" className="size-4 text-wine-600" />
                {t("admin.shop.addOwner")}
              </h3>
              <p className="mb-4 mt-1 text-xs leading-relaxed text-ink-500">
                {t("admin.shop.newOwnerHint")}
              </p>
              <AddOwnerForm
                action={addOwnerAction}
                csrf={session.csrfToken}
                shopId={shop.id}
                locale={locale}
              />
            </div>
          </section>

          <section className="card overflow-hidden border-[#efd7d2]">
            <div className="border-b border-[#f2e0dc] bg-[#fff8f6] px-5 py-4 sm:px-6">
              <h2 className="flex items-center gap-2 font-display text-xl text-[#8a3a30]">
                <Icon name="alert" className="size-5" />
                {t("admin.shop.dangerZone")}
              </h2>
            </div>
            <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="max-w-lg">
                <p className="text-sm font-semibold text-ink-800">
                  {isActive ? t("admin.shop.archive") : t("admin.shop.reactivate")}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-500">
                  {isActive
                    ? t("admin.shop.archiveConfirmText")
                    : t("admin.shop.reactivateConfirmText")}
                </p>
              </div>
              {isActive ? (
                <ConfirmAction
                  action={archiveShopAction}
                  fields={{ csrf: session.csrfToken, shopId: shop.id }}
                  title={t("admin.shop.archiveConfirmTitle")}
                  description={t("admin.shop.archiveConfirmText")}
                  confirmLabel={t("admin.shop.archive")}
                  cancelLabel={t("common.cancel")}
                  triggerLabel={t("admin.shop.archive")}
                  triggerIcon="archive"
                  pendingText={t("common.saving")}
                />
              ) : (
                <ConfirmAction
                  action={reactivateShopAction}
                  fields={{ csrf: session.csrfToken, shopId: shop.id }}
                  title={t("admin.shop.reactivateConfirmTitle")}
                  description={t("admin.shop.reactivateConfirmText")}
                  confirmLabel={t("admin.shop.reactivate")}
                  cancelLabel={t("common.cancel")}
                  triggerLabel={t("admin.shop.reactivate")}
                  triggerIcon="rotate"
                  triggerVariant="primary"
                  confirmVariant="primary"
                  pendingText={t("common.saving")}
                />
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-ink-400">
                {t("common.status")}
              </p>
              <ShopStatusBadge
                status={shop.status}
                activeLabel={t("admin.shop.statusActive")}
                archivedLabel={t("admin.shop.statusArchived")}
              />
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <p className="text-ink-400">{t("admin.shop.canonical")}</p>
                <a
                  href={canonicalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-0.5 flex items-center gap-1 truncate font-medium text-wine-700 hover:underline"
                  dir="ltr"
                >
                  {shop.slug}.{baseDomain}
                  <Icon name="external" className="size-3 shrink-0" />
                </a>
              </div>
              <div className="paper-divider" />
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-400">{t("admin.shops.created")}</span>
                <span className="text-ink-700">{formatDate(shop.createdAt, locale)}</span>
              </div>
              {shop.archivedAt ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-400">{t("admin.shop.archivedOn")}</span>
                  <span className="text-ink-700">
                    {formatDate(shop.archivedAt, locale)}
                  </span>
                </div>
              ) : null}
            </div>

            <Link
              href={routes.shopHistory(shop.id)}
              className={`${buttonClass("secondary", "sm")} mt-5 w-full`}
            >
              <Icon name="clock" className="size-4" />
              {t("admin.shop.history")}
            </Link>
          </section>

          <section className="card p-5">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-ink-400">
              {t("admin.shop.stats")}
            </p>
            <dl className="mt-3 divide-y divide-line-soft">
              {[
                {
                  label: t("admin.shops.products"),
                  value: shop.counts.products,
                  icon: "flower" as const,
                },
                {
                  label: t("admin.shops.orders"),
                  value: shop.counts.orders,
                  icon: "receipt" as const,
                },
                {
                  label: t("admin.shops.owners"),
                  value: activeOwners.length,
                  icon: "users" as const,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <dt className="flex items-center gap-2 text-xs text-ink-500">
                    <Icon name={item.icon} className="size-3.5 text-wine-500" />
                    {item.label}
                  </dt>
                  <dd className="price font-display text-lg text-ink-900">
                    {formatNumber(item.value)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {oldSlugs.length > 0 ? (
            <section className="card p-5">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-ink-400">
                {t("admin.shop.aliases")}
              </p>
              <ul className="mt-3 space-y-2">
                {oldSlugs.map((slug) => (
                  <li
                    key={slug}
                    className="flex items-center gap-2 rounded-lg border border-line-soft bg-cream-50/60 px-2.5 py-1.5 text-[0.7rem] text-ink-500"
                    dir="ltr"
                  >
                    <Icon name="link" className="size-3 text-ink-300" />
                    <span className="truncate">
                      {slug}.{baseDomain}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
