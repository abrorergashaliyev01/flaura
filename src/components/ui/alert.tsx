import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/ui/icon";

const tones = {
  success: {
    wrap: "border-sage-300/70 bg-sage-100/80 text-sage-700",
    icon: "check-circle" as IconName,
  },
  error: {
    wrap: "border-[#efcdc8] bg-[#fff4f2] text-[#96352a]",
    icon: "alert" as IconName,
  },
  info: {
    wrap: "border-wine-100 bg-wine-50/80 text-wine-800",
    icon: "info" as IconName,
  },
  warning: {
    wrap: "border-gold-200 bg-[#fbf4e4] text-gold-600",
    icon: "alert" as IconName,
  },
} as const;

export type AlertTone = keyof typeof tones;

export function Alert({
  tone = "info",
  title,
  children,
  className,
  icon,
}: {
  tone?: AlertTone;
  title?: string;
  children?: ReactNode;
  className?: string;
  icon?: IconName;
}) {
  const config = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed",
        config.wrap,
        className,
      )}
    >
      <Icon name={icon ?? config.icon} className="mt-0.5 size-[1.05rem]" />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? (
          <div className={cn(title && "mt-0.5", "opacity-90")}>{children}</div>
        ) : null}
      </div>
    </div>
  );
}
