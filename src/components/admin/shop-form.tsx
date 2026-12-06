"use client";

import { useActionState, useId, useState } from "react";
import Link from "next/link";
import { idleState, type ActionState } from "@/lib/action-types";
import { translatorFor } from "@/i18n";
import type { Locale } from "@/i18n/locale";
import { generateSlug } from "@/lib/slug";
import { Field } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { Icon } from "@/components/ui/icon";
import { buttonClass } from "@/components/ui/button";

type ShopValues = {
  id?: string;
  name: string;
  slug: string;
  address: string;
  orderPhone: string;
};

export function ShopForm({
  mode,
  action,
  csrf,
  baseDomain,
  initial,
  locale,
}: {
  mode: "create" | "edit";
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  csrf: string;
  baseDomain: string;
  initial?: ShopValues;
  locale: Locale;
}) {
  const t = translatorFor(locale);
  const [state, formAction, pending] = useActionState(action, idleState);
  const [name, setName] = useState(initial?.name ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [owners, setOwners] = useState([
    { key: 1, phone: "", fullName: "", password: "" },
  ]);
  const prefixId = useId();

  const fieldError = (key: string) => {
    const value = state.fieldErrors?.[key];
    return value ? t(value) : undefined;
  };

  const updateName = (value: string) => {
    setName(value);
    if (mode === "create" && !slugTouched) setSlug(generateSlug(value));
  };

  const addOwnerRow = () => {
    setOwners((rows) => [
      ...rows,
      { key: (rows.at(-1)?.key ?? 0) + 1, phone: "", fullName: "", password: "" },
    ]);
  };

  const removeOwnerRow = (key: number) => {
    setOwners((rows) => (rows.length > 1 ? rows.filter((row) => row.key !== key) : rows));
  };

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="csrf" value={csrf} />
      {initial?.id ? <input type="hidden" name="shopId" value={initial.id} /> : null}

      {state.status === "error" && state.error ? (
        <Alert tone="error">{t(state.error)}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{t(state.message)}</Alert>
      ) : null}

      <section className="card overflow-hidden">
        <div className="border-b border-line-soft bg-cream-50/60 px-5 py-4 sm:px-6">
          <h2 className="font-display text-xl text-ink-900">
            {mode === "create" ? t("admin.shop.newTitle") : t("admin.shop.details")}
          </h2>
          <p className="mt-1 text-xs text-ink-500">
            {mode === "create" ? t("admin.shops.subtitle") : t("admin.shop.slugHint")}
          </p>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label={t("admin.shop.name")}
              htmlFor={`${prefixId}-name`}
              required
              error={fieldError("name")}
            >
              <input
                id={`${prefixId}-name`}
                name="name"
                className="input"
                value={name}
                onChange={(event) => updateName(event.target.value)}
                placeholder={t("admin.shop.namePlaceholder")}
                maxLength={160}
                required
                aria-invalid={Boolean(fieldError("name"))}
              />
            </Field>

            <Field
              label={t("admin.shop.orderPhone")}
              htmlFor={`${prefixId}-order-phone`}
              required
              error={fieldError("orderPhone")}
            >
              <input
                id={`${prefixId}-order-phone`}
                name="orderPhone"
                type="tel"
                inputMode="tel"
                dir="ltr"
                className="input"
                defaultValue={initial?.orderPhone ?? ""}
                placeholder={t("auth.phonePlaceholder")}
                required
                aria-invalid={Boolean(fieldError("orderPhone"))}
              />
            </Field>
          </div>

          <Field
            label={t("admin.shop.address")}
            htmlFor={`${prefixId}-address`}
            required
            hint={t("admin.shop.addressHint")}
            error={fieldError("address")}
          >
            <textarea
              id={`${prefixId}-address`}
              name="address"
              className="textarea"
              defaultValue={initial?.address ?? ""}
              rows={2}
              maxLength={500}
              required
              aria-invalid={Boolean(fieldError("address"))}
            />
          </Field>

          <div className="rounded-xl border border-line-soft bg-cream-50/50 p-4">
            <Field
              label={t("admin.shop.slug")}
              htmlFor={`${prefixId}-slug`}
              hint={t("admin.shop.slugHint")}
              error={fieldError("slug")}
            >
              <div className="flex overflow-hidden rounded-md border border-line bg-surface focus-within:border-wine-400 focus-within:ring-4 focus-within:ring-wine-500/12">
                <input
                  id={`${prefixId}-slug`}
                  name="slug"
                  className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2.5 text-sm text-ink-900 outline-none"
                  value={slug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    setSlug(event.target.value.toLowerCase());
                  }}
                  placeholder={mode === "create" ? "atirgul-buketlari" : undefined}
                  maxLength={63}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={Boolean(fieldError("slug"))}
                />
                <span className="flex max-w-[60%] items-center truncate border-l border-line-soft bg-cream-50 px-3 text-xs text-ink-400">
                  .{baseDomain.replace(/^https?:\/\//, "")}
                </span>
              </div>
            </Field>
            <p className="mt-2.5 flex items-center gap-1.5 text-[0.7rem] text-ink-400">
              <Icon name="link" className="size-3.5" />
              <span className="truncate" dir="ltr">
                {slug ? `${slug}.${baseDomain.replace(/^https?:\/\//, "")}` : "…"}
              </span>
            </p>
          </div>
        </div>
      </section>

      {mode === "create" ? (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft bg-cream-50/60 px-5 py-4 sm:px-6">
            <div>
              <h2 className="font-display text-xl text-ink-900">
                {t("admin.shop.initialOwner")}
              </h2>
              <p className="mt-1 max-w-lg text-xs leading-relaxed text-ink-500">
                {t("admin.shop.newOwnerHint")}
              </p>
            </div>
            <button
              type="button"
              onClick={addOwnerRow}
              className={buttonClass("secondary", "sm")}
            >
              <Icon name="plus" className="size-4" />
              {t("admin.shop.addOwner")}
            </button>
          </div>

          <div className="divide-y divide-line-soft">
            {owners.map((owner, index) => (
              <div key={owner.key} className="space-y-4 p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-2 text-sm font-semibold text-ink-700">
                    <span className="grid size-6 place-items-center rounded-full bg-wine-50 text-[0.65rem] font-bold text-wine-700">
                      {index + 1}
                    </span>
                    {index === 0
                      ? t("admin.shop.initialOwner")
                      : t("admin.shop.extraOwners")}
                  </p>
                  {owners.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeOwnerRow(owner.key)}
                      className="btn btn-ghost btn-sm text-[#9b2c22] hover:bg-[#fff0ed]"
                    >
                      <Icon name="x" className="size-4" />
                      {t("common.remove")}
                    </button>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label={t("admin.shop.ownerPhone")}
                    htmlFor={`${prefixId}-owner-phone-${owner.key}`}
                    required={index === 0}
                    error={fieldError(`owners.${index}.phone`)}
                  >
                    <input
                      id={`${prefixId}-owner-phone-${owner.key}`}
                      name="ownerPhone"
                      type="tel"
                      inputMode="tel"
                      dir="ltr"
                      className="input"
                      placeholder={t("auth.phonePlaceholder")}
                      aria-invalid={Boolean(fieldError(`owners.${index}.phone`))}
                    />
                  </Field>

                  <Field
                    label={t("admin.shop.ownerName")}
                    htmlFor={`${prefixId}-owner-name-${owner.key}`}
                    error={fieldError(`owners.${index}.fullName`)}
                  >
                    <input
                      id={`${prefixId}-owner-name-${owner.key}`}
                      name="ownerName"
                      className="input"
                      maxLength={160}
                      autoComplete="off"
                    />
                  </Field>
                </div>

                <Field
                  label={t("admin.shop.ownerPassword")}
                  htmlFor={`${prefixId}-owner-password-${owner.key}`}
                  hint={t("admin.shop.ownerPasswordHint")}
                  error={fieldError(`owners.${index}.password`)}
                >
                  <input
                    id={`${prefixId}-owner-password-${owner.key}`}
                    name="ownerPassword"
                    type="password"
                    className="input max-w-md"
                    minLength={0}
                    maxLength={128}
                    autoComplete="new-password"
                    aria-invalid={Boolean(fieldError(`owners.${index}.password`))}
                  />
                </Field>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link
          href={mode === "create" ? "/shops" : `/shops/${initial?.id ?? ""}`}
          className={buttonClass("secondary")}
        >
          {t("common.cancel")}
        </Link>
        <SubmitButton pendingText={t("common.saving")} disabled={pending}>
          <Icon name="check" className="size-4" />
          {mode === "create" ? t("common.create") : t("common.save")}
        </SubmitButton>
      </div>
    </form>
  );
}
