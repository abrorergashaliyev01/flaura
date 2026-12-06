"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { routes } from "@/lib/routes";
import { addLine } from "@/lib/cart";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/icon";

export type CardImage = { id: string; url: string };

/**
 * Catalogue card. The whole card is a link to the product page through an
 * absolutely positioned overlay; carousel controls and the add-to-cart button
 * sit above it. When a product has several photos they can be swiped or stepped
 * through without leaving the catalogue.
 */
export function ProductCard({
  shopId,
  product,
  labels,
  index = 0,
  sizes,
}: {
  shopId: string;
  product: {
    id: string;
    name: string;
    imageAlt: string;
    priceLabel: string;
    detail: string | null;
    images: CardImage[];
  };
  labels: {
    view: string;
    add: string;
    added: string;
    imageNumber: string;
    previous: string;
    next: string;
  };
  index?: number;
  sizes?: string;
}) {
  const [active, setActive] = useState(0);
  const [added, setAdded] = useState(false);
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
    // The overlay link would otherwise navigate after a swipe.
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
        href={routes.product(product.id)}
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

      <div ref={mediaRef} className="product-media relative aspect-[4/5]">
        {current ? (
          <Image
            src={current.url}
            alt={product.imageAlt}
            fill
            unoptimized
            draggable={false}
            sizes={sizes ?? "(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 25vw"}
            className="object-cover"
          />
        ) : (
          <span className="grid size-full place-items-center text-ink-300">
            <Icon name="image" className="size-8" />
          </span>
        )}

        {multiple ? (
          <>
            <button
              type="button"
              aria-label={labels.previous}
              onClick={() => step(-1)}
              className="absolute left-2 top-1/2 z-20 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-cream-50/90 text-wine-800 shadow-sm backdrop-blur transition hover:bg-cream-50 active:scale-95"
            >
              <Icon name="chevron-left" className="size-4" />
            </button>
            <button
              type="button"
              aria-label={labels.next}
              onClick={() => step(1)}
              className="absolute right-2 top-1/2 z-20 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-cream-50/90 text-wine-800 shadow-sm backdrop-blur transition hover:bg-cream-50 active:scale-95"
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

      <div className="flex flex-1 flex-col gap-1.5 p-3.5 sm:p-4">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink-900 transition group-hover:text-wine-700">
          {product.name}
        </h3>
        {product.detail ? (
          <p className="text-[0.66rem] text-ink-400">{product.detail}</p>
        ) : null}
        <div className="mt-auto flex flex-col gap-2.5 pt-1.5">
          <p className="price font-display text-lg leading-none text-wine-800">
            {product.priceLabel}
          </p>
          <button
            type="button"
            onClick={() => {
              addLine(shopId, product.id, 1);
              setAdded(true);
              window.setTimeout(() => setAdded(false), 1600);
            }}
            className={cn(
              "relative z-20 inline-flex h-10 w-full items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 text-[0.64rem] font-semibold transition active:scale-[0.99] sm:gap-1.5 sm:px-3 sm:text-[0.72rem]",
              added
                ? "bg-sage-100 text-sage-800 ring-1 ring-sage-300"
                : "bg-wine-700 text-cream-50 hover:bg-wine-800",
            )}
          >
            <Icon name={added ? "check" : "bag"} className="size-4" />
            <span aria-live="polite">{added ? labels.added : labels.add}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
