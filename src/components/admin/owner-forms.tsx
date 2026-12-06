"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { idleState, type ActionState } from "@/lib/action-types";
import { translatorFor } from "@/i18n";
import type { Locale } from "@/i18n/locale";
import { Field } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { Modal } from "@/components/ui/modal";
import { Icon } from "@/components/ui/icon";
import { buttonClass } from "@/components/ui/button";

export function AddOwnerForm({
  action,
  csrf,
  shopId,
  locale,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  csrf: string;
  shopId: string;
  locale: Locale;
}) {
  const t = translatorFor(locale);
  const [state, formAction, pending] = useActionState(action, idleState);
  const formRef = useRef<HTMLFormElement>(null);
  const prefix = useId();

  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);

  const fieldError = (key: string) => {
    const value = state.fieldErrors?.[key];
    return value ? t(value) : undefined;
  };

  return (
    <form ref={formRef} action={formAction} className="space-y-4">
      <input type="hidden" name="csrf" value={csrf} />
      <input type="hidden" name="shopId" value={shopId} />

      {state.status === "success" && state.message ? (
        <Alert tone="success">{t(state.message)}</Alert>
      ) : null}
      {state.status === "error" && state.error ? (
        <Alert tone="error">{t(state.error)}</Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t("admin.shop.ownerPhone")}
          htmlFor={`${prefix}-phone`}
          required
          error={fieldError("phone")}
        >
          <input
            id={`${prefix}-phone`}
            name="phone"
            type="tel"
            inputMode="tel"
            dir="ltr"
            className="input"
            placeholder={t("auth.phonePlaceholder")}
            required
            aria-invalid={Boolean(fieldError("phone"))}
          />
        </Field>
        <Field
          label={t("admin.shop.ownerName")}
          htmlFor={`${prefix}-name`}
          error={fieldError("fullName")}
        >
          <input
            id={`${prefix}-name`}
            name="fullName"
            className="input"
            maxLength={160}
            autoComplete="off"
          />
        </Field>
      </div>

      <Field
        label={t("admin.shop.ownerPassword")}
        htmlFor={`${prefix}-password`}
        hint={t("admin.shop.addOwnerExistingHint")}
        error={fieldError("password")}
      >
        <input
          id={`${prefix}-password`}
          name="password"
          type="password"
          className="input sm:max-w-sm"
          maxLength={128}
          autoComplete="new-password"
          aria-invalid={Boolean(fieldError("password"))}
        />
      </Field>

      <div className="flex justify-end">
        <SubmitButton size="sm" pendingText={t("common.saving")} disabled={pending}>
          <Icon name="plus" className="size-4" />
          {t("admin.shop.addOwner")}
        </SubmitButton>
      </div>
    </form>
  );
}

export function ResetOwnerPassword({
  action,
  csrf,
  shopId,
  userId,
  ownerName,
  locale,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  csrf: string;
  shopId: string;
  userId: string;
  ownerName: string;
  locale: Locale;
}) {
  const t = translatorFor(locale);
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, idleState);
  const formId = useId();
  const prefix = useId();

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-ghost btn-sm"
        title={t("admin.shop.resetPassword")}
      >
        <Icon name="lock" className="size-4" />
        <span className="hidden sm:inline">{t("admin.shop.resetPassword")}</span>
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`${t("admin.shop.resetPassword")} — ${ownerName}`}
        description={t("admin.shop.resetPasswordHint")}
        size="sm"
        closeLabel={t("common.close")}
        footer={
          <>
            <button
              type="button"
              className={buttonClass("secondary")}
              onClick={() => setOpen(false)}
            >
              {t("common.cancel")}
            </button>
            <SubmitButton
              form={formId}
              pendingText={t("common.saving")}
              disabled={pending}
            >
              {t("common.save")}
            </SubmitButton>
          </>
        }
      >
        <form id={formId} action={formAction} className="space-y-4">
          <input type="hidden" name="csrf" value={csrf} />
          <input type="hidden" name="shopId" value={shopId} />
          <input type="hidden" name="userId" value={userId} />
          {state.status === "success" && state.message ? (
            <Alert tone="success">{t(state.message)}</Alert>
          ) : null}
          {state.status === "error" && state.error ? (
            <Alert tone="error">{t(state.error)}</Alert>
          ) : null}
          <Field
            label={t("fields.password")}
            htmlFor={`${prefix}-new-password`}
            required
            error={
              state.fieldErrors?.password ? t(state.fieldErrors.password) : undefined
            }
          >
            <input
              id={`${prefix}-new-password`}
              name="password"
              type="password"
              className="input"
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
              required
            />
          </Field>
        </form>
      </Modal>
    </>
  );
}
