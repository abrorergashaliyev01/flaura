"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/icon";
import { buttonClass } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import type { ActionState } from "@/lib/action-types";

export type OwnerProductCardData = {
  id: string;
  name: string;
  detail: string | null;
  priceLabel: string;
  unitLabel: string;
  imageAlt: string;
  imageCountLabel: string | null;
  images: { id: string; url: string }[];
};

/**
 * Owner catalogue card. The whole card opens the product page; a multi-image
 * product can still be swiped or stepped through in place, and the edit/delete
 * controls sit above the card link.
 */
export function OwnerProductCard({
  product,
  labels,
  csrf,
  deleteAction,
  index = 0,
}: {
  product: OwnerProductCardData;
  labels: {
    view: string;
    edit: string;
    deleteTitle: string;
    deleteDescription: string;
    deleteConfirm: string;
    cancel: string;
    pending: string;
    deleteLabel: string;
    previous: string;
    next: string;
    imageNumber: string;
  };
  csrf: string;
  deleteAction: (formData: FormData) => Promise<ActionState | void>;
  index?: number;
}) {
  const [active, setActive] = useState(0);
  const mediaRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  const images = product.images;
  const current = images[active] ?? images[0];
  const multiple = images.length > 1;

  const step = (direction: number) => {
    setActive((value) => (value + direction + images.length) % images.length);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    const rect = mediaRef.current?.getBoundingClientRect();
    if (!rect) return;
    const inside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;
    gesture.current = inside ? { x: event.clientX, y: event.clientY } : null;
    if (inside) event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const start = gesture.current;
    gesture.current = null;
    if (!start || !multiple) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) return;
    // The overlay link must not navigate after a swipe.
    suppressClick.current = true;
    window.setTimeout(() => {
      suppressClick.current = false;
    }, 150);
    step(dx < 0 ? 1 : -1);
  };

  return (
    <article
      className="product-card card card-hover group relative flex h-full touch-pan-y flex-col overflow-hidden animate-fade-up"
      style={{ animationDelay: `${Math.min(index, 5) * 45}ms` }}
    >
      <Link
        href={routes.dashboardProduct(product.id)}
        aria-label={`${labels.view}: ${product.name}`}
        draggable={false}
        className="absolute inset-0 z-10"
        onClick={(event) => {
          if (suppressClick.current) event.preventDefault();
        }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          gesture.current = null;
        }}
      />

      <div
        ref={mediaRef}
        className="product-media relative aspect-square sm:aspect-[4/3]"
      >
        {current ? (
          <Image
            src={current.url}
            alt={product.imageAlt}
            fill
            unoptimized
            draggable={false}
            sizes="(max-width: 640px) 50vw, (max-width: 1280px) 50vw, 33vw"
            className="object-cover"
          />
        ) : (
          <span className="grid size-full place-items-center text-ink-300">
            <Icon name="image" className="size-8" />
          </span>
        )}

        <div className="pointer-events-none absolute inset-x-2 top-2 z-20 flex items-center justify-between">
          <span className="rounded-full bg-cream-50/92 px-2 py-0.5 text-[0.58rem] font-semibold uppercase tracking-wide text-wine-700 shadow-sm sm:px-2.5 sm:py-1 sm:text-[0.62rem]">
            {product.unitLabel}
          </span>
          {product.imageCountLabel ? (
            <span className="rounded-full bg-ink-900/55 px-1.5 py-0.5 text-[0.56rem] font-semibold text-cream-50 sm:px-2 sm:text-[0.6rem]">
              {product.imageCountLabel}
            </span>
          ) : null}
        </div>

        {multiple ? (
          <>
            <button
              type="button"
              aria-label={labels.previous}
              onClick={() => step(-1)}
              className="absolute left-2 top-1/2 z-20 hidden size-8 -translate-y-1/2 place-items-center rounded-full bg-cream-50/90 text-wine-800 shadow-sm backdrop-blur transition hover:bg-cream-50 active:scale-95 sm:grid"
            >
              <Icon name="chevron-left" className="size-4" />
            </button>
            <button
              type="button"
              aria-label={labels.next}
              onClick={() => step(1)}
              className="absolute right-2 top-1/2 z-20 hidden size-8 -translate-y-1/2 place-items-center rounded-full bg-cream-50/90 text-wine-800 shadow-sm backdrop-blur transition hover:bg-cream-50 active:scale-95 sm:grid"
            >
              <Icon name="chevron-right" className="size-4" />
            </button>
            <div className="absolute inset-x-0 bottom-2 z-20 flex items-center justify-center gap-0.5">
              {images.map((image, dot) => (
                <button
                  key={image.id}
                  type="button"
                  aria-label={labels.imageNumber
                    .replace("{current}", String(dot + 1))
                    .replace("{total}", String(images.length))}
                  aria-pressed={dot === active}
                  onClick={() => setActive(dot)}
                  className="grid size-5 place-items-center rounded-full"
                >
                  <span
                    className={cn(
                      "block h-1.5 rounded-full transition-all",
                      dot === active ? "w-4 bg-cream-50" : "w-1.5 bg-cream-50/65",
                    )}
                  />
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>

      <div className="pointer-events-none flex flex-1 flex-col gap-2 p-3 sm:p-4">
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-[0.82rem] font-semibold leading-snug text-ink-900 transition group-hover:text-wine-700 sm:text-sm">
            {product.name}
          </h3>
          {product.detail ? (
            <p className="mt-1 line-clamp-1 text-[0.62rem] text-ink-400 sm:text-[0.7rem]">
              {product.detail}
            </p>
          ) : null}
        </div>

        <div className="mt-auto flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between sm:gap-2">
          <p className="price font-display text-[0.95rem] leading-none text-wine-800 sm:text-xl">
            {product.priceLabel}
          </p>
          <div className="pointer-events-auto relative z-20 flex shrink-0 items-center gap-1 self-end sm:self-auto">
            <Link
              href={routes.dashboardProductEdit(product.id)}
              aria-label={labels.edit}
              className={buttonClass("secondary", "sm", "h-8 px-2 sm:px-3")}
            >
              <Icon name="pencil" className="size-3.5" />
              <span className="hidden sm:inline">{labels.edit}</span>
            </Link>
            <ConfirmAction
              action={deleteAction}
              fields={{ csrf, productId: product.id }}
              title={labels.deleteTitle}
              description={labels.deleteDescription}
              confirmLabel={labels.deleteConfirm}
              cancelLabel={labels.cancel}
              triggerLabel={labels.deleteLabel}
              triggerIcon="trash"
              triggerVariant="ghost"
              triggerClassName="btn-sm text-[#9b2c22] hover:bg-[#fff0ed]"
              iconOnly
              pendingText={labels.pending}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
