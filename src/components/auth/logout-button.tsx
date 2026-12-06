"use client";

import { logoutAction } from "@/actions/auth";
import { Icon } from "@/components/ui/icon";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ButtonVariant } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export function LogoutButton({
  csrf,
  label,
  pendingLabel,
  variant = "ghost",
  className,
  compact,
}: {
  csrf: string;
  label: string;
  pendingLabel: string;
  variant?: ButtonVariant;
  className?: string;
  compact?: boolean;
}) {
  return (
    <form action={logoutAction} className={className}>
      <input type="hidden" name="csrf" value={csrf} />
      <SubmitButton
        variant={variant}
        size={compact ? "icon" : "md"}
        pendingText={pendingLabel}
        className={cn(!compact && "w-full justify-start", compact && "btn-icon")}
        title={label}
        aria-label={label}
      >
        <Icon name="logout" className="size-[1.1rem]" />
        {!compact ? <span>{label}</span> : null}
      </SubmitButton>
    </form>
  );
}
