"use client";

import { Heart } from "lucide-react";
import type { WishlistItem } from "@/lib/wishlist.mts";
import { useWishlist } from "./wishlist-provider";

export default function WishlistButton({ item, className = "" }: { item: WishlistItem; className?: string }) {
  const { items, toggle, ready } = useWishlist();
  const saved = items.some((savedItem) => savedItem.id === item.id);
  return (
    <button
      aria-label={saved ? `Remove ${item.name} from your wishlist` : `Add ${item.name} to your wishlist`}
      aria-pressed={saved}
      className={`storefront-wishlist-button${saved ? " is-saved" : ""}${className ? ` ${className}` : ""}`}
      disabled={!ready}
      onClick={() => toggle(item)}
      type="button"
    >
      <Heart aria-hidden="true" fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
