"use client";

/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { buttonClass, type ButtonVariant } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

export function QrDialog({
  label,
  title,
  description,
  hint,
  downloadLabel,
  cancelLabel,
  closeLabel,
  previewAlt,
  variant = "secondary",
  className,
}: {
  label: string;
  title: string;
  description: string;
  hint: string;
  downloadLabel: string;
  cancelLabel: string;
  closeLabel: string;
  previewAlt: string;
  variant?: ButtonVariant;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [loadedAt] = useState(() => Date.now());

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(buttonClass(variant), className)}
      >
        <Icon name="qr" className="size-4" />
        {label}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        description={description}
        size="md"
        closeLabel={closeLabel}
        footer={
          <>
            <button
              type="button"
              className={buttonClass("secondary")}
              onClick={() => setOpen(false)}
            >
              {cancelLabel}
            </button>
            <a
              href="/dashboard/products/qr/download.png"
              download
              className={buttonClass("primary")}
            >
              <Icon name="download" className="size-4" />
              {downloadLabel}
            </a>
          </>
        }
      >
        <div className="flex flex-col items-center gap-4">
          <div className="w-full max-w-[19rem] overflow-hidden rounded-2xl border border-line bg-white p-2 shadow-[0_18px_40px_-26px_rgba(91,21,42,0.55)]">
            <img
              src={`/dashboard/products/qr/preview.svg?v=${loadedAt}`}
              alt={previewAlt}
              className="aspect-square w-full"
              width={1000}
              height={1000}
            />
          </div>
          <p className="max-w-sm text-center text-xs leading-relaxed text-ink-500">
            {hint}
          </p>
        </div>
      </Modal>
    </>
  );
}
