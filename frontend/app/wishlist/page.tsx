import type { Metadata } from "next";
import { StorefrontAnnouncement, StorefrontFooter, StorefrontHeader } from "@/app/storefront-chrome";
import WishlistContent from "@/app/wishlist-content";

export const metadata: Metadata = { title: "Wishlist", robots: { index: false, follow: false } };

export default function WishlistPage() {
  return <div className="storefront-shell"><StorefrontAnnouncement /><StorefrontHeader /><WishlistContent /><StorefrontFooter /></div>;
}
