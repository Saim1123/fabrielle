import type { Metadata } from "next";

import BagContent from "./bag-content";
import { StorefrontAnnouncement, StorefrontFooter, StorefrontHeader } from "@/app/storefront-chrome";

export const metadata: Metadata = {
  title: "Shopping bag",
  description: "Review the pieces in your Fabrielle shopping bag.",
};

export default function ShoppingBagPage() {
  return (
    <div className="storefront-shell">
      <StorefrontAnnouncement />
      <StorefrontHeader />
      <BagContent />
      <StorefrontFooter />
    </div>
  );
}
