"use client";

import Link from "next/link";

import { useShoppingBag } from "./shopping-bag-provider";

export default function ShoppingBagLink({ mobile = false }: { mobile?: boolean }) {
  const { count } = useShoppingBag();
  const label = mobile ? "Shopping bag" : "Bag";
  const accessibleCount = count === 1 ? "1 item" : `${count} items`;

  return (
    <Link
      aria-label={`Shopping bag${count ? `, ${accessibleCount}` : ""}`}
      className="storefront-bag-link"
      href="/bag"
    >
      {label}{count ? <span className="storefront-bag-link__count">{count}</span> : null}
    </Link>
  );
}
