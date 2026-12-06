import type { ShopStatus } from "@/generated/prisma/client";
import { cn } from "@/lib/cn";

export function ShopStatusBadge({
  status,
  activeLabel,
  archivedLabel,
}: {
  status: ShopStatus;
  activeLabel: string;
  archivedLabel: string;
}) {
  return (
    <span
      className={cn("badge", status === "ACTIVE" ? "badge-active" : "badge-archived")}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          status === "ACTIVE" ? "bg-sage-500" : "bg-ink-300",
        )}
      />
      {status === "ACTIVE" ? activeLabel : archivedLabel}
    </span>
  );
}
