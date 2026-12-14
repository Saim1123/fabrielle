"use client";

import Link from "next/link";

import { BagIcon } from "./storefront-icons";
import { useShoppingBag } from "./shopping-bag-provider";

export default function ShoppingBagLink({ mobile = false }: { mobile?: boolean }) {
  const { count } = useShoppingBag();
  const label = mobile ? "Shopping bag" : "Bag";
  const accessibleCount = count === 1 ? "1 item" : `${count} items`;

  return (
    <Link
      aria-label={`Shopping bag${count ? `, ${accessibleCount}` : ""}`}
      className={`storefront-bag-link${mobile ? "" : " storefront-utility-icon"}`}
      href="/bag"
      title={count ? `Shopping bag, ${accessibleCount}` : "Shopping bag"}
    >
      {mobile ? label : <BagIcon />}{count ? <span className="storefront-bag-link__count">{count}</span> : null}
    </Link>
  );
}
