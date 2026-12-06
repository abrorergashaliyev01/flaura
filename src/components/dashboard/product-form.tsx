"use client";

/* eslint-disable @next/next/no-img-element */

import { useActionState, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { idleState, type ActionState } from "@/lib/action-types";
import { useActionRedirect } from "@/lib/use-action-redirect";
import { translatorFor } from "@/i18n";
import type { Locale } from "@/i18n/locale";
import { routes } from "@/lib/routes";
import { Field } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { Icon } from "@/components/ui/icon";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type ExistingImage = { id: string; url: string };
type NewImage = { file: File; url: string };

export function ProductForm({
  mode,
  action,
  csrf,
  locale,
  initial,
  existingImages = [],
}: {
  mode: "create" | "edit";
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  csrf: string;
  locale: Locale;
  initial?: {
    id: string;
    name: string;
    description: string | null;
    sellUnit: "BUKET" | "DONA";
    flowerCount: number;
    priceUzs: string;
  };
  existingImages?: ExistingImage[];
}) {
  const t = translatorFor(locale);
  const [state, formAction, pending] = useActionState(action, idleState);
  const prefix = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [sellUnit, setSellUnit] = useState<"BUKET" | "DONA">(
    initial?.sellUnit ?? "BUKET",
  );
  const [kept, setKept] = useState<string[]>(existingImages.map((image) => image.id));
  const [newImages, setNewImages] = useState<NewImage[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  useActionRedirect(state);

  useEffect(() => {
    return () => {
      for (const image of newImages) URL.revokeObjectURL(image.url);
    };
    // Only revoke on unmount; additions are revoked individually.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fieldError = (key: string) => {
    const value = state.fieldErrors?.[key];
    return value ? t(value) : undefined;
  };

  const totalImages = kept.length + newImages.length;

  const syncInput = (images: NewImage[]) => {
    if (!inputRef.current) return;
    const transfer = new DataTransfer();
    for (const image of images) transfer.items.add(image.file);
    inputRef.current.files = transfer.files;
  };

  const onFiles = (files: FileList | null) => {
    const available = Math.max(0, 3 - kept.length);
    const accepted = Array.from(files ?? [])
      .filter((file) => /^image\/(jpeg|png|webp)$/.test(file.type))
      .slice(0, available)
      .map((file) => ({ file, url: URL.createObjectURL(file) }));

    const hadExtra = (files?.length ?? 0) > accepted.length;
    setLocalError(hadExtra && available > 0 ? t("products.formImageTooMany") : null);
    for (const image of newImages) URL.revokeObjectURL(image.url);
    setNewImages(accepted);
    syncInput(accepted);
  };

  const removeNew = (index: number) => {
    const target = newImages[index];
    if (target) URL.revokeObjectURL(target.url);
    const next = newImages.filter((_, position) => position !== index);
    setNewImages(next);
    syncInput(next);
  };

  const toggleKeep = (id: string) => {
    setLocalError(null);
    setKept((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (totalImages < 1) {
      event.preventDefault();
      setLocalError(t("products.formImagesRequired"));
    }
  };

  return (
    <form action={formAction} onSubmit={onSubmit} className="space-y-6">
      <input type="hidden" name="csrf" value={csrf} />
      {initial?.id ? <input type="hidden" name="productId" value={initial.id} /> : null}
      {kept.map((id) => (
        <input key={id} type="hidden" name="keepImage" value={id} />
      ))}

      {state.status === "error" && state.error ? (
        <Alert tone="error">{t(state.error)}</Alert>
      ) : null}
      {localError ? <Alert tone="error">{localError}</Alert> : null}

      <section className="card overflow-hidden">
        <div className="border-b border-line-soft bg-cream-50/60 px-5 py-4 sm:px-6">
          <h2 className="font-display text-xl text-ink-900">
            {mode === "create" ? t("products.formNewTitle") : t("products.formEditTitle")}
          </h2>
          <p className="mt-1 text-xs text-ink-500">{t("products.subtitle")}</p>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <Field
            label={t("products.formName")}
            htmlFor={`${prefix}-name`}
            required
            error={fieldError("name")}
          >
            <input
              id={`${prefix}-name`}
              name="name"
              className="input"
              defaultValue={initial?.name ?? ""}
              placeholder={t("products.formNamePlaceholder")}
              maxLength={160}
              required
              aria-invalid={Boolean(fieldError("name"))}
            />
          </Field>

          <Field
            label={t("products.formDescription")}
            htmlFor={`${prefix}-description`}
            optionalLabel={t("common.optional")}
            hint={t("products.formDescriptionHint")}
            error={fieldError("description")}
          >
            <textarea
              id={`${prefix}-description`}
              name="description"
              className="textarea min-h-24 resize-y"
              defaultValue={initial?.description ?? ""}
              placeholder={t("products.formDescriptionPlaceholder")}
              maxLength={600}
              rows={4}
              aria-invalid={Boolean(fieldError("description"))}
            />
          </Field>

          <div>
            <span className="label">{t("products.formType")}</span>
            <div className="grid grid-cols-2 gap-3">
              {(["BUKET", "DONA"] as const).map((unit) => (
                <label
                  key={unit}
                  className={cn(
                    "relative flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition",
                    sellUnit === unit
                      ? "border-wine-400 bg-wine-50/70 shadow-[0_0_0_3px_rgba(171,61,88,0.08)]"
                      : "border-line bg-surface hover:border-sand-300",
                  )}
                >
                  <input
                    type="radio"
                    name="sellUnit"
                    value={unit}
                    checked={sellUnit === unit}
                    onChange={() => setSellUnit(unit)}
                    className="sr-only"
                  />
                  <span
                    className={cn(
                      "grid size-9 place-items-center rounded-full",
                      sellUnit === unit
                        ? "bg-wine-700 text-cream-50"
                        : "bg-cream-200 text-ink-500",
                    )}
                  >
                    <Icon
                      name={unit === "BUKET" ? "flower" : "leaf"}
                      className="size-[1.05rem]"
                    />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-ink-900">
                      {unit === "BUKET"
                        ? t("products.unitBuket")
                        : t("products.unitDona")}
                    </span>
                    <span className="block text-[0.68rem] text-ink-400">
                      {unit === "BUKET" ? t("store.perBouquet") : t("store.perStem")}
                    </span>
                  </span>
                  {sellUnit === unit ? (
                    <span className="absolute right-3 top-3 grid size-4 place-items-center rounded-full bg-wine-600 text-white">
                      <Icon name="check" className="size-2.5" strokeWidth={3} />
                    </span>
                  ) : null}
                </label>
              ))}
            </div>
            {fieldError("sellUnit") ? (
              <p className="field-error">{fieldError("sellUnit")}</p>
            ) : null}
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            {sellUnit === "BUKET" ? (
              <Field
                label={t("products.formFlowerCount")}
                htmlFor={`${prefix}-count`}
                required
                hint={t("products.formFlowerCountHint")}
                error={fieldError("flowerCount")}
              >
                <input
                  id={`${prefix}-count`}
                  name="flowerCount"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={10_000}
                  step={1}
                  className="input"
                  defaultValue={initial?.flowerCount ?? 15}
                  required
                  aria-invalid={Boolean(fieldError("flowerCount"))}
                />
              </Field>
            ) : (
              <input type="hidden" name="flowerCount" value="1" />
            )}

            <Field
              label={t("products.formPrice")}
              htmlFor={`${prefix}-price`}
              required
              hint={t("products.formPriceHint")}
              error={fieldError("priceUzs")}
            >
              <div className="relative">
                <input
                  id={`${prefix}-price`}
                  name="priceUzs"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  dir="ltr"
                  className="input pr-16 text-right price"
                  defaultValue={initial?.priceUzs ?? ""}
                  placeholder="250000"
                  maxLength={15}
                  required
                  aria-invalid={Boolean(fieldError("priceUzs"))}
                />
                <span className="pointer-events-none absolute inset-y-0 right-3.5 grid place-items-center text-xs font-medium text-ink-400">
                  {t("products.formPriceSuffix")}
                </span>
              </div>
            </Field>
          </div>
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-line-soft bg-cream-50/60 px-5 py-4 sm:px-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl text-ink-900">
              {t("products.formImages")}
            </h2>
            <span
              className={cn(
                "badge",
                totalImages >= 1 && totalImages <= 3 ? "badge-active" : "badge-archived",
              )}
            >
              {t("products.formImageCount", { count: totalImages })}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-500">
            {t("products.formImagesHint")}
          </p>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {existingImages.map((image, index) => {
              const active = kept.includes(image.id);
              return (
                <div
                  key={image.id}
                  className={cn(
                    "group relative aspect-square overflow-hidden rounded-xl border bg-cream-200",
                    active ? "border-line" : "border-dashed border-ink-300 opacity-45",
                  )}
                >
                  <img
                    src={image.url}
                    alt={t("a11y.productImage", { name: initial?.name ?? "" })}
                    className="size-full object-cover"
                  />
                  {index === 0 && active ? (
                    <span className="absolute left-2 top-2 rounded-full bg-wine-700/90 px-2 py-0.5 text-[0.6rem] font-semibold text-cream-50">
                      1
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => toggleKeep(image.id)}
                    className={cn(
                      "absolute inset-0 grid place-items-center bg-ink-900/40 text-cream-50 opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100",
                      !active && "opacity-100",
                    )}
                    aria-label={active ? t("products.formRemoveImage") : t("common.add")}
                    aria-pressed={!active}
                  >
                    <span className="grid size-8 place-items-center rounded-full bg-ink-900/60">
                      <Icon name={active ? "trash" : "plus"} className="size-4" />
                    </span>
                  </button>
                </div>
              );
            })}

            {newImages.map((image, index) => (
              <div
                key={image.url}
                className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-cream-200"
              >
                <img
                  src={image.url}
                  alt={t("a11y.productImage", { name: initial?.name ?? "" })}
                  className="size-full object-cover"
                />
                <span className="absolute left-2 top-2 rounded-full bg-sage-700/90 px-2 py-0.5 text-[0.6rem] font-semibold text-cream-50">
                  {t("common.add")}
                </span>
                <button
                  type="button"
                  onClick={() => removeNew(index)}
                  className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-ink-900/55 text-cream-50 transition hover:bg-wine-700"
                  aria-label={t("a11y.removeImage")}
                >
                  <Icon name="x" className="size-3.5" />
                </button>
              </div>
            ))}

            {totalImages < 3 ? (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-sand-300 bg-cream-50/60 p-3 text-center transition hover:border-wine-300 hover:bg-wine-50/40">
                <span className="grid size-10 place-items-center rounded-full bg-wine-50 text-wine-600">
                  <Icon name="upload" className="size-5" />
                </span>
                <span className="text-[0.72rem] font-semibold text-ink-700">
                  {t("products.formChooseImages")}
                </span>
                <span className="text-[0.6rem] leading-tight text-ink-400">
                  {t("products.formDropHint")}
                </span>
                <input
                  ref={inputRef}
                  type="file"
                  name="images"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="sr-only"
                  onChange={(event) => onFiles(event.target.files)}
                />
              </label>
            ) : null}
          </div>

          <p className="flex items-center gap-1.5 text-[0.7rem] text-ink-400">
            <Icon name="info" className="size-3.5" />
            {t("products.formFirstImageNote")}
          </p>
        </div>
      </section>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link href={routes.dashboardProducts} className={buttonClass("secondary")}>
          {t("common.cancel")}
        </Link>
        <SubmitButton pendingText={t("common.saving")} disabled={pending}>
          <Icon name="check" className="size-4" />
          {mode === "create" ? t("products.formCreate") : t("products.formUpdate")}
        </SubmitButton>
      </div>
    </form>
  );
}
