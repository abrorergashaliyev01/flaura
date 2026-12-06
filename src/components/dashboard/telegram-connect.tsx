"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { translatorFor } from "@/i18n";
import type { Locale } from "@/i18n/locale";
import {
  initialTelegramLinkState,
  type TelegramLinkState,
} from "@/lib/telegram/link-state";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { Icon } from "@/components/ui/icon";

export function TelegramConnect({
  connected,
  telegramUserId,
  action,
  csrf,
  locale,
}: {
  connected: boolean;
  telegramUserId: string | null;
  action: (state: TelegramLinkState, formData: FormData) => Promise<TelegramLinkState>;
  csrf: string;
  locale: Locale;
}) {
  const t = translatorFor(locale);
  const router = useRouter();
  const [state, formAction] = useActionState(action, initialTelegramLinkState);

  return (
    <div className="space-y-4">
      {connected ? (
        <div className="flex items-start gap-3 rounded-xl border border-sage-300/70 bg-sage-100/70 px-4 py-3 text-sm text-sage-700">
          <Icon name="check-circle" className="mt-0.5 size-[1.05rem]" />
          <div>
            <p className="font-semibold">{t("profile.telegramConnected")}</p>
            {telegramUserId ? (
              <p className="mt-0.5 text-xs opacity-80" dir="ltr">
                {t("profile.telegramConnectedTo")}: {telegramUserId}
              </p>
            ) : null}
            <p className="mt-1 text-xs leading-relaxed opacity-80">
              {t("profile.telegramOrdersNote")}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-xl border border-line bg-cream-50/80 px-4 py-3 text-sm text-ink-600">
          <Icon name="telegram" className="mt-0.5 size-[1.05rem] text-wine-600" />
          <div>
            <p className="font-semibold text-ink-900">
              {t("profile.telegramNotConnected")}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-500">
              {t("profile.telegramConnectHint")}
            </p>
          </div>
        </div>
      )}

      {state.status === "error" && state.error ? (
        <Alert tone="error">{t(state.error)}</Alert>
      ) : null}

      {state.status === "success" && state.deepLink ? (
        <div className="space-y-3">
          <a
            href={state.deepLink}
            target="_blank"
            rel="noreferrer noopener"
            className="btn btn-primary btn-sm"
          >
            <Icon name="telegram" className="size-4" />
            {t("profile.telegramOpen")}
          </a>
          <p className="text-xs leading-relaxed text-ink-500">
            {t("profile.telegramWaiting")}
          </p>
          <button
            type="button"
            onClick={() => router.refresh()}
            className="btn btn-secondary btn-sm"
          >
            <Icon name="refresh" className="size-4" />
            {t("common.retry")}
          </button>
        </div>
      ) : !connected ? (
        <form action={formAction}>
          <input type="hidden" name="csrf" value={csrf} />
          <SubmitButton variant="primary" size="sm" pendingText={t("common.loading")}>
            <Icon name="link" className="size-4" />
            {t("profile.telegramConnect")}
          </SubmitButton>
        </form>
      ) : null}
    </div>
  );
}
