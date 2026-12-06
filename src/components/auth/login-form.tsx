"use client";

import { useActionState, useState } from "react";
import { loginAction } from "@/app/login/actions";
import { idleState } from "@/lib/action-types";
import { useActionRedirect } from "@/lib/use-action-redirect";
import { translatorFor } from "@/i18n";
import type { Locale } from "@/i18n/locale";
import { Icon } from "@/components/ui/icon";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";

export function LoginForm({
  locale,
  surface,
  next,
}: {
  locale: Locale;
  surface: "platform" | "shop";
  next?: string;
}) {
  const t = translatorFor(locale);
  const [state, formAction, pending] = useActionState(loginAction, idleState);
  const [showPassword, setShowPassword] = useState(false);
  const error = state.status === "error" ? state.error : undefined;

  useActionRedirect(state);

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {error ? (
        <Alert tone="error">
          <p>{t(error)}</p>
        </Alert>
      ) : null}

      <div>
        <label className="label" htmlFor="phone">
          {t("auth.phoneLabel")}
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-ink-400">
            <Icon name="phone" className="size-[1.05rem]" />
          </span>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="username"
            dir="ltr"
            required
            aria-invalid={Boolean(state.fieldErrors?.phone) || Boolean(error)}
            className="input pl-11 tracking-wide"
            placeholder={t("auth.phonePlaceholder")}
            defaultValue=""
          />
        </div>
        {state.fieldErrors?.phone ? (
          <p className="field-error" role="alert">
            {t(state.fieldErrors.phone)}
          </p>
        ) : null}
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <label className="label" htmlFor="password">
            {t("auth.passwordLabel")}
          </label>
        </div>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-ink-400">
            <Icon name="lock" className="size-[1.05rem]" />
          </span>
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            minLength={1}
            maxLength={128}
            aria-invalid={Boolean(state.fieldErrors?.password) || Boolean(error)}
            className="input pl-11 pr-12"
            placeholder="••••••••"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-lg text-ink-400 transition hover:text-wine-600"
            aria-label={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
            aria-pressed={showPassword}
            tabIndex={-1}
          >
            <Icon name="eye" className="size-[1.05rem]" />
          </button>
        </div>
        {state.fieldErrors?.password ? (
          <p className="field-error" role="alert">
            {t(state.fieldErrors.password)}
          </p>
        ) : null}
      </div>

      <SubmitButton
        className="w-full"
        size="lg"
        pendingText={t("auth.signingIn")}
        disabled={pending}
      >
        {t("auth.signIn")}
        <Icon name="arrow-right" className="size-4" />
      </SubmitButton>

      <p className="flex items-start gap-2 pt-1 text-xs leading-relaxed text-ink-400">
        <Icon name="lock" className="mt-px size-3.5 shrink-0" />
        <span>{t("auth.loginFootnote")}</span>
      </p>

      <span className="sr-only">
        {surface === "platform" ? "SUPERADMIN" : "SHOP_OWNER"}
      </span>
    </form>
  );
}
