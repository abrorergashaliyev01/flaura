"use client";

import { useState } from "react";
import { addLine } from "@/lib/cart";
import { Icon } from "@/components/ui/icon";

/** Add-to-cart action on the product page. */
export function ProductPurchase({
  shopId,
  productId,
  addLabel,
  addedLabel,
}: {
  shopId: string;
  productId: string;
  addLabel: string;
  addedLabel: string;
}) {
  const [added, setAdded] = useState(false);

  return (
    <button
      type="button"
      className="btn btn-primary min-w-56"
      onClick={() => {
        addLine(shopId, productId, 1);
        setAdded(true);
        window.setTimeout(() => setAdded(false), 1800);
      }}
    >
      <Icon name={added ? "check" : "bag"} className="size-4" />
      <span aria-live="polite">{added ? addedLabel : addLabel}</span>
    </button>
  );
}
