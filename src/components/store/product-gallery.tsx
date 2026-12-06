"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Image from "next/image";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/icon";

/**
 * Product detail gallery. When a product has more than one photo the images
 * become a carousel: arrows, dots and a swipe are enough, so there are no
 * thumbnail buttons underneath.
 */
export function ProductGallery({
  images,
  alt,
  labels,
}: {
  images: { id: string; url: string }[];
  alt: string;
  labels: { previous: string; next: string; imageNumber: string };
}) {
  const [active, setActive] = useState(0);
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const current = images[active] ?? images[0];
  const multiple = images.length > 1;

  if (!current) return null;

  const step = (direction: number) => {
    setActive((value) => (value + direction + images.length) % images.length);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    gesture.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = gesture.current;
    gesture.current = null;
    if (!start || !multiple) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) return;
    step(dx < 0 ? 1 : -1);
  };

  return (
    <div
      className="product-media relative aspect-[4/5] touch-pan-y overflow-hidden rounded-[1.75rem] border border-line bg-cream-200 shadow-[0_30px_60px_-40px_rgba(91,21,42,0.45)]"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        gesture.current = null;
      }}
    >
      <Image
        src={current.url}
        alt={alt}
        fill
        unoptimized
        priority
        draggable={false}
        sizes="(max-width: 1024px) 100vw, 50vw"
        className="object-cover"
      />

      {multiple ? (
        <>
          <button
            type="button"
            aria-label={labels.previous}
            onClick={() => step(-1)}
            className="absolute left-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-cream-50/90 text-wine-800 shadow-sm backdrop-blur transition hover:bg-cream-50 active:scale-95"
          >
            <Icon name="chevron-left" className="size-5" />
          </button>
          <button
            type="button"
            aria-label={labels.next}
            onClick={() => step(1)}
            className="absolute right-3 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-cream-50/90 text-wine-800 shadow-sm backdrop-blur transition hover:bg-cream-50 active:scale-95"
          >
            <Icon name="chevron-right" className="size-5" />
          </button>
          <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-1">
            {images.map((image, dot) => (
              <button
                key={image.id}
                type="button"
                aria-label={labels.imageNumber
                  .replace("{current}", String(dot + 1))
                  .replace("{total}", String(images.length))}
                aria-pressed={dot === active}
                onClick={() => setActive(dot)}
                className="grid size-6 place-items-center rounded-full"
              >
                <span
                  className={cn(
                    "block h-2 rounded-full transition-all",
                    dot === active ? "w-6 bg-cream-50" : "w-2 bg-cream-50/65",
                  )}
                />
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
