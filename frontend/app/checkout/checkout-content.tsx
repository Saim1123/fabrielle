"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import StorefrontImage from "@/app/storefront-image";
import { useShoppingBag } from "@/app/shopping-bag-provider";
import { formatHomepagePrice } from "@/lib/homepage-catalog.mts";
import { buildCheckoutSummary, shouldRedirectEmptyCheckout } from "@/lib/checkout.mts";
import { shoppingBagCentsToDecimal } from "@/lib/shopping-bag.mts";
import CheckoutInformationForm from "./checkout-information-form";

export default function CheckoutContent() {
  const router = useRouter();
  const { items, count, ready } = useShoppingBag();
  const redirectToBag = shouldRedirectEmptyCheckout(ready, count);

  useEffect(() => {
    if (redirectToBag) router.replace("/bag");
  }, [redirectToBag, router]);

  if (!ready || redirectToBag) {
    return (
      <main className="storefront-checkout-page">
        <p className="storefront-checkout-redirect" role="status">
          {ready ? "Your bag is empty. Returning to your bag…" : "Restoring your bag…"}
        </p>
      </main>
    );
  }

  const summary = buildCheckoutSummary(items);

  return (
    <main className="storefront-checkout-page">
      <nav className="storefront-checkout-breadcrumb" aria-label="Checkout progress">
        <Link href="/bag">Shopping bag</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="step">Your information</span>
      </nav>

      <header className="storefront-checkout-heading">
        <p className="storefront-eyebrow">Fabrielle · Checkout</p>
        <h1>Your information</h1>
        <p>Share your contact and delivery details for this selection.</p>
      </header>

      <div className="storefront-checkout-layout">
        <div className="storefront-checkout-primary">
          <CheckoutInformationForm />
        </div>

        <aside className="storefront-checkout-summary" aria-labelledby="checkout-summary-title">
          <div className="storefront-checkout-summary__heading">
            <h2 id="checkout-summary-title">Your selection</h2>
            <span>{summary.itemCount} {summary.itemCount === 1 ? "piece" : "pieces"}</span>
          </div>
          <ul className="storefront-checkout-summary__items">
            {summary.lines.map((line) => (
              <li className="storefront-checkout-summary__item" key={line.variantId}>
                <StorefrontImage
                  src={line.productImage}
                  alt={line.productName}
                  fallbackLabel={line.productName}
                  className="storefront-checkout-summary__image"
                  sizes="64px"
                />
                <div className="storefront-checkout-summary__item-copy">
                  <h3>{line.productName}</h3>
                  <p>{line.sizeType === "CUSTOM" ? "Custom sizing" : "Standard sizing"} · {line.sizeLabel}</p>
                  <p>Qty {line.quantity} · {formatHomepagePrice(line.unitPrice)} each</p>
                </div>
                <span className="storefront-checkout-summary__line-price">
                  {formatHomepagePrice(shoppingBagCentsToDecimal(line.lineSubtotalCents))}
                </span>
              </li>
            ))}
          </ul>
          <div className="storefront-checkout-summary__total">
            <span>Subtotal</span>
            <strong>{formatHomepagePrice(shoppingBagCentsToDecimal(summary.subtotalCents))}</strong>
          </div>
          <p className="storefront-checkout-summary__note">
            Prices are display snapshots in USD and must be revalidated before any future checkout.
          </p>
          <Link className="storefront-checkout-summary__edit" href="/bag">Return to bag to make changes</Link>
        </aside>
      </div>
    </main>
  );
}
