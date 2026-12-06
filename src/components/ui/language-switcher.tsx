"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { Spinner } from "@/components/ui/submit-button";
import type { Locale } from "@/i18n/locale";

/** Locale switch. Persists in a cookie and re-renders the server tree. */
export function LanguageSwitcher({
  locale,
  label,
  labels,
  compact,
  dense,
  className,
}: {
  locale: Locale;
  label: string;
  labels: Record<Locale, string>;
  compact?: boolean;
  dense?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const choose = (next: Locale) => {
    if (next === locale || pending) return;
    startTransition(async () => {
      try {
        await fetch("/api/locale", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ locale: next }),
        });
        router.refresh();
      } catch {
        // The switcher is non-critical; keep the current locale on failure.
      }
    });
  };

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border border-line bg-surface/80",
        dense
          ? "gap-0.5 p-0.5 text-[0.6rem] sm:gap-1 sm:p-1 sm:text-[0.68rem]"
          : compact
            ? "gap-1 p-1 text-[0.68rem]"
            : "gap-1 p-1 text-xs",
        className,
      )}
      role="group"
      aria-label={label}
    >
      {pending ? (
        <span className="px-1.5 text-ink-400">
          <Spinner className="size-3.5" />
        </span>
      ) : null}
      {(Object.keys(labels) as Locale[]).map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => choose(option)}
          aria-pressed={option === locale}
          className={cn(
            "rounded-full font-semibold transition",
            dense ? "px-1.5 py-0.5 sm:px-2.5 sm:py-1" : "px-2.5 py-1",
            option === locale
              ? "bg-wine-700 text-cream-50 shadow-sm"
              : "text-ink-500 hover:bg-wine-50 hover:text-wine-700",
          )}
        >
          {labels[option]}
        </button>
      ))}
    </div>
  );
}
