import type { Metadata } from "next";

import CheckoutContent from "./checkout-content";
import { StorefrontAnnouncement, StorefrontFooter, StorefrontHeader } from "@/app/storefront-chrome";

export const metadata: Metadata = {
  title: "Checkout information",
  description: "Enter your contact and delivery details for a Fabrielle selection.",
};

export default function CheckoutPage() {
  return (
    <div className="storefront-shell">
      <StorefrontAnnouncement />
      <StorefrontHeader />
      <CheckoutContent />
      <StorefrontFooter />
    </div>
  );
}
