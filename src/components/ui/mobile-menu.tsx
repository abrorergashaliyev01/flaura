"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

/** Accessible slide-over used for mobile navigation menus. */
export function MobileMenu({
  label,
  closeLabel,
  title,
  children,
  align = "left",
  className,
}: {
  label: string;
  closeLabel: string;
  title: string;
  children: ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("btn btn-ghost btn-icon", className)}
        aria-label={label}
        aria-expanded={open}
      >
        <Icon name="menu" className="size-[1.2rem]" />
      </button>
      {open
        ? createPortal(
            // Rendered in a portal: the trigger sits inside a sticky header with
            // `backdrop-filter`, which would otherwise become the containing
            // block for this fixed overlay and clip it to the header height.
            <div className="fixed inset-0 z-50 lg:hidden">
              <button
                type="button"
                className="absolute inset-0 bg-ink-900/45 backdrop-blur-[2px] animate-fade-in"
                onClick={() => setOpen(false)}
                aria-label={closeLabel}
                tabIndex={-1}
              />
              <div
                className={cn(
                  "absolute inset-y-0 flex w-[18.5rem] max-w-[86vw] flex-col overflow-y-auto border-line bg-cream-50 p-5 shadow-2xl animate-fade-in",
                  align === "left" ? "left-0 border-r" : "right-0 border-l",
                )}
                role="dialog"
                aria-modal="true"
                aria-label={title}
              >
                <div className="mb-5 flex items-center justify-between">
                  <span className="font-display text-lg text-ink-900">{title}</span>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="btn btn-ghost btn-icon"
                    aria-label={closeLabel}
                  >
                    <Icon name="x" className="size-[1.1rem]" />
                  </button>
                </div>
                <div onClick={() => setOpen(false)}>{children}</div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
