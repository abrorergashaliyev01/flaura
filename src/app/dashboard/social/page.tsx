import type { Metadata } from "next";
import { requireShopOwner } from "@/lib/auth/guards";
import { getTranslation } from "@/i18n/server";
import { hasMessage } from "@/i18n";
import type { MessageKey } from "@/i18n/messages/uz-Latn";
import { listSocialLinks } from "@/lib/services/social";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { Icon } from "@/components/ui/icon";
import { SocialLinkForm } from "@/components/dashboard/social-link-form";
import { ConfirmAction } from "@/components/ui/confirm-action";
import {
  removeSocialLinkAction,
  saveSocialLinkAction,
} from "@/app/dashboard/social/actions";

export const metadata: Metadata = { title: "Ijtimoiy tarmoqlar" };

export default async function SocialPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const access = await requireShopOwner();
  const { locale, t } = await getTranslation();
  const params = await searchParams;
  const links = await listSocialLinks(access.shop.id);

  const byPlatform = {
    INSTAGRAM: links.find((link) => link.platform === "INSTAGRAM")?.url ?? "",
    TELEGRAM: links.find((link) => link.platform === "TELEGRAM")?.url ?? "",
  };

  const flashKey = params.error || params.ok;
  const flash = hasMessage(flashKey) ? (flashKey as MessageKey) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("dashboard.title")}
        title={t("social.title")}
        description={t("social.subtitle")}
      />

      {flash ? <Alert tone={params.error ? "error" : "success"}>{t(flash)}</Alert> : null}

      <div className="grid gap-4 md:grid-cols-2">
        {(["INSTAGRAM", "TELEGRAM"] as const).map((platform) => {
          const url = byPlatform[platform];
          return (
            <div key={platform} className="card flex flex-col overflow-hidden">
              <SocialLinkForm
                platform={platform}
                initialUrl={url}
                action={saveSocialLinkAction}
                csrf={access.session.csrfToken}
                locale={locale}
              />
              {url ? (
                <div className="flex items-center justify-between gap-3 border-t border-line-soft bg-cream-50/70 px-4 py-3 sm:px-5">
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="min-w-0 truncate text-xs font-medium text-wine-700 hover:underline"
                    dir="ltr"
                  >
                    {url.replace(/^https:\/\//, "")}
                  </a>
                  <ConfirmAction
                    action={removeSocialLinkAction}
                    fields={{ csrf: access.session.csrfToken, platform }}
                    title={t("social.remove")}
                    description={t("social.removeConfirm")}
                    confirmLabel={t("common.remove")}
                    cancelLabel={t("common.cancel")}
                    triggerLabel={t("common.remove")}
                    triggerIcon="trash"
                    triggerVariant="ghost"
                    triggerClassName="btn-sm text-[#9b2c22] hover:bg-[#fff0ed]"
                    pendingText={t("common.saving")}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-xs leading-relaxed text-ink-500">
        <Icon name="info" className="mt-0.5 size-4 shrink-0 text-gold-500" />
        <p>{t("social.emptyHint")}</p>
      </div>
    </div>
  );
}
