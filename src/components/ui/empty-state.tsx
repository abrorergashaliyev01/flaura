import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icon";

export function EmptyState({
  icon = "flower",
  title,
  description,
  action,
  compact,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={
        compact
          ? "flex flex-col items-center gap-3 px-6 py-10 text-center"
          : "flex flex-col items-center gap-4 px-6 py-16 text-center sm:py-20"
      }
    >
      <span className="grid size-14 place-items-center rounded-full border border-wine-100 bg-wine-50 text-wine-500">
        <Icon name={icon} className="size-6" />
      </span>
      <div className="max-w-sm space-y-1.5">
        <h3 className="font-display text-xl text-ink-900">{title}</h3>
        {description ? (
          <p className="text-sm leading-relaxed text-ink-500">{description}</p>
        ) : null}
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
