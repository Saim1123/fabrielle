import type { Metadata } from "next";

import CheckoutReviewContent from "./review-content";
import { StorefrontAnnouncement, StorefrontFooter, StorefrontHeader } from "@/app/storefront-chrome";

export const metadata: Metadata = {
  title: "Review checkout",
  description: "Review your Fabrielle selection and delivery details.",
};

export default function CheckoutReviewPage() {
  return (
    <div className="storefront-shell">
      <StorefrontAnnouncement />
      <StorefrontHeader />
      <CheckoutReviewContent />
      <StorefrontFooter />
    </div>
  );
}
