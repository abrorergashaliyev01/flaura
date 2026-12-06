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

export function OrderPhoneForm({
  initialPhone,
  action,
  csrf,
  locale,
}: {
  initialPhone: string;
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  csrf: string;
  locale: Locale;
}) {
  const t = translatorFor(locale);
  const [state, formAction] = useActionState(action, idleState);
  useActionRedirect(state);
  const fieldError = state.fieldErrors?.phone ? t(state.fieldErrors.phone) : undefined;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="csrf" value={csrf} />
      {state.status === "error" && state.error ? (
        <Alert tone="error">{t(state.error)}</Alert>
      ) : null}
      <Field
        label={t("profile.orderPhone")}
        htmlFor="order-phone"
        hint={t("profile.orderPhoneHint")}
        error={fieldError}
      >
        <input
          id="order-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          defaultValue={initialPhone}
          className="input h-11 max-w-sm"
          placeholder={t("auth.phonePlaceholder")}
          dir="ltr"
          aria-invalid={Boolean(fieldError)}
        />
      </Field>
      <SubmitButton variant="primary" size="sm" pendingText={t("common.saving")}>
        <Icon name="check" className="size-4" />
        {t("profile.updatePhone")}
      </SubmitButton>
    </form>
  );
}
