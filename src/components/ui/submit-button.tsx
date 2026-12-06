"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/icon";

type Props = Omit<ComponentProps<"button">, "children"> & {
  children: React.ReactNode;
  pendingText?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
};

/** Submit button that reflects the enclosing form's pending state. */
export function SubmitButton({
  children,
  pendingText,
  variant = "primary",
  size = "md",
  className,
  ...rest
}: Props) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={cn(buttonClass(variant, size), className)}
      disabled={pending || rest.disabled}
      aria-busy={pending || undefined}
      {...rest}
    >
      {pending ? (
        <>
          <Spinner />
          {pendingText ?? children}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("size-4 animate-spin", className)}
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="2.4"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconSubmit({
  icon,
  label,
  pendingText,
  variant = "ghost",
  className,
}: {
  icon: ComponentProps<typeof Icon>["name"];
  label: string;
  pendingText?: string;
  variant?: ButtonVariant;
  className?: string;
}) {
  return (
    <SubmitButton
      variant={variant}
      size="icon"
      aria-label={label}
      title={label}
      pendingText={pendingText}
      className={className}
    >
      <Icon name={icon} className="size-[1.1rem]" />
      <span className="sr-only">{label}</span>
    </SubmitButton>
  );
}
