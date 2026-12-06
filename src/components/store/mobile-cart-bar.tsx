"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { routes } from "@/lib/routes";
import { Icon } from "@/components/ui/icon";
import { useCartCount } from "@/components/store/cart-badge";

/**
 * On phones the cart lives in a fixed bar at the bottom of the viewport; the
 * header keeps only the shop identity, contact and language controls.
 */
export function MobileCartBar({ shopId, label }: { shopId: string; label: string }) {
  const count = useCartCount(shopId);
  const pathname = usePathname();

  if (pathname === routes.cart) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-cream-50/95 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 backdrop-blur-md sm:hidden">
      <Link
        href={routes.cart}
        aria-label={`${label}${count > 0 ? ` (${count})` : ""}`}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-wine-700 text-sm font-semibold text-cream-50 shadow-[0_14px_30px_-16px_rgba(91,21,42,0.9)] transition active:scale-[0.99]"
      >
        <Icon name="bag" className="size-[1.1rem]" />
        <span>{label}</span>
        {count > 0 ? (
          <span className="grid min-w-5 place-items-center rounded-full bg-cream-50 px-1.5 text-[0.68rem] font-bold leading-5 text-wine-800">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </Link>
    </div>
  );
}
