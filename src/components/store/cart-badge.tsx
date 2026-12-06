"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CART_EVENT, cartCount, readCart } from "@/lib/cart";
import { routes } from "@/lib/routes";
import { Icon } from "@/components/ui/icon";

/** Live cart line count for one shop, kept in sync across tabs. */
export function useCartCount(shopId: string): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const sync = () => setCount(cartCount(readCart(shopId)));
    sync();
    const onCart = (event: Event) => {
      const detail = (event as CustomEvent<{ shopId?: string }>).detail;
      if (!detail || detail.shopId === shopId) sync();
    };
    window.addEventListener(CART_EVENT, onCart);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CART_EVENT, onCart);
      window.removeEventListener("storage", sync);
    };
  }, [shopId]);

  return count;
}

/** Live cart badge. Reads only the current shop's localStorage key. */
export function CartBadge({
  shopId,
  label,
  className,
}: {
  shopId: string;
  label: string;
  className?: string;
}) {
  const count = useCartCount(shopId);

  return (
    <Link
      href={routes.cart}
      className={className}
      aria-label={`${label}${count > 0 ? ` (${count})` : ""}`}
    >
      <span className="relative inline-flex">
        <Icon name="bag" className="size-5" />
        {count > 0 ? (
          <span className="absolute -right-2 -top-2 grid min-w-4 place-items-center rounded-full bg-wine-600 px-1 text-[0.58rem] font-bold leading-4 text-cream-50">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </span>
    </Link>
  );
}
