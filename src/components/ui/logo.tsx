import { cn } from "@/lib/cn";

/* eslint-disable @next/next/no-img-element -- static brand SVGs are served as-is */

/**
 * Brand assets live in `public/brand` and are derived from the supplied Flaura
 * logo: the full lockup for large surfaces, the wordmark initial for compact
 * marks, and a light lockup for dark backgrounds.
 */
const LOGO_SRC = "/brand/flaura-logo.svg";
const LOGO_LIGHT_SRC = "/brand/flaura-logo-light.svg";
const MONOGRAM_LIGHT_SRC = "/brand/flaura-monogram-light.svg";

/** Full Flaura lockup. Decorative unless `alt` is provided. */
export function FlauraLogo({
  tone = "brand",
  alt,
  className,
}: {
  tone?: "brand" | "light";
  alt?: string;
  className?: string;
}) {
  return (
    <img
      src={tone === "light" ? LOGO_LIGHT_SRC : LOGO_SRC}
      alt={alt ?? ""}
      aria-hidden={alt ? undefined : true}
      draggable={false}
      className={cn("block h-auto max-w-full select-none", className)}
    />
  );
}

/** The "F" from the Flaura wordmark, on a magenta tile. */
export function MonogramMark({
  className,
  compact,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span
      className={cn(
        "relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-[0.85rem]",
        "bg-gradient-to-br from-orchid-500 via-orchid-600 to-orchid-800",
        "shadow-[0_8px_18px_-10px_rgba(94,10,73,0.75)] ring-1 ring-white/25",
        compact && "size-9",
        className,
      )}
      aria-hidden="true"
    >
      <img
        src={MONOGRAM_LIGHT_SRC}
        alt=""
        draggable={false}
        className={cn("block w-auto select-none", compact ? "h-[56%]" : "h-[58%]")}
      />
      <span className="pointer-events-none absolute inset-x-1 top-0 h-px bg-white/35" />
    </span>
  );
}

export function Wordmark({
  name,
  subtitle,
  compact,
  className,
}: {
  name: string;
  subtitle?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <MonogramMark compact={compact} />
      <span className="min-w-0">
        <span className="block truncate font-display text-[1.05rem] font-semibold uppercase leading-tight tracking-[0.1em] text-ink-900">
          {name}
        </span>
        {subtitle ? (
          <span className="block truncate text-[0.68rem] font-medium uppercase tracking-[0.16em] text-ink-400">
            {subtitle}
          </span>
        ) : null}
      </span>
    </span>
  );
}
