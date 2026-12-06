"use client";

import { useActionState } from "react";
import { idleState, type ActionState } from "@/lib/action-types";
import { useActionRedirect } from "@/lib/use-action-redirect";
import { translatorFor } from "@/i18n";
import type { Locale } from "@/i18n/locale";
import { Field } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

const PREFIXES = {
  INSTAGRAM: "https://instagram.com/",
  TELEGRAM: "https://t.me/",
} as const;

const PLATFORMS = {
  INSTAGRAM: {
    icon: "instagram" as const,
    placeholderKey: "social.instagramPlaceholder" as const,
  },
  TELEGRAM: {
    icon: "telegram" as const,
    placeholderKey: "social.telegramPlaceholder" as const,
  },
};

export function SocialLinkForm({
  platform,
  initialUrl,
  action,
  csrf,
  locale,
}: {
  platform: "INSTAGRAM" | "TELEGRAM";
  initialUrl: string;
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  csrf: string;
  locale: Locale;
}) {
  const t = translatorFor(locale);
  const [state, formAction] = useActionState(action, idleState);
  useActionRedirect(state);
  const meta = PLATFORMS[platform];
  const title = platform === "INSTAGRAM" ? t("social.instagram") : t("social.telegram");
  const fieldError = state.fieldErrors?.url ? t(state.fieldErrors.url) : undefined;
  const prefix = PREFIXES[platform];
  const initialUsername = initialUrl.startsWith(prefix)
    ? initialUrl.slice(prefix.length)
    : "";

  return (
    <form action={formAction} className="flex h-full flex-col gap-4 p-4 sm:p-5">
      <input type="hidden" name="csrf" value={csrf} />
      <input type="hidden" name="platform" value={platform} />

      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-wine-50 text-wine-700">
          <Icon name={meta.icon} className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-lg leading-tight text-ink-900">{title}</h2>
          <p className="text-[0.68rem] text-ink-400">{t("social.oneEach")}</p>
        </div>
        {initialUrl ? (
          <span className="ml-auto badge badge-active">
            <Icon name="check" className="size-3" />
            {t("social.publicHint")}
          </span>
        ) : null}
      </div>

      {state.status === "error" && state.error ? (
        <Alert tone="error">{t(state.error)}</Alert>
      ) : null}

      <Field
        label={title}
        htmlFor={`social-${platform}`}
        hint={t("social.publicHint")}
        error={fieldError}
      >
        <div
          className={cn(
            "flex h-11 items-stretch overflow-hidden rounded-xl border border-line bg-surface transition focus-within:border-wine-400 focus-within:ring-2 focus-within:ring-wine-500/15",
            fieldError && "border-[#d8a49c]",
          )}
        >
          <span
            className="flex select-none items-center gap-1.5 border-r border-line-soft bg-cream-100 px-3 text-xs font-medium text-ink-500"
            dir="ltr"
          >
            <Icon name={meta.icon} className="size-3.5 text-ink-300" />
            {prefix}
          </span>
          <input
            id={`social-${platform}`}
            name="url"
            type="text"
            defaultValue={initialUsername}
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            className="h-full w-full min-w-0 bg-transparent px-3 text-left text-sm text-ink-900 outline-none placeholder:text-ink-300"
            placeholder={t(meta.placeholderKey)}
            aria-invalid={Boolean(fieldError)}
          />
        </div>
      </Field>

      <div className="mt-auto">
        <SubmitButton variant="primary" size="sm" pendingText={t("common.saving")}>
          <Icon name="check" className="size-4" />
          {t("social.save")}
        </SubmitButton>
      </div>
    </form>
  );
}
