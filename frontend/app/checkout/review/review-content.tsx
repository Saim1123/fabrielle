"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import StorefrontImage from "@/app/storefront-image";
import { useShoppingBag } from "@/app/shopping-bag-provider";
import { formatHomepagePrice } from "@/lib/homepage-catalog.mts";
import {
  buildCheckoutSummary,
  CHECKOUT_PAYMENT_SETUP_AVAILABLE,
  CHECKOUT_REVIEW_LINKS,
  getCheckoutReviewRedirect,
  validateCheckoutInformation,
} from "@/lib/checkout.mts";
import { shoppingBagCentsToDecimal } from "@/lib/shopping-bag.mts";
import { useCheckoutInformation } from "../checkout-information-store";

export default function CheckoutReviewContent() {
  const router = useRouter();
  const checkout = useCheckoutInformation();
  const bag = useShoppingBag();
  const redirect = getCheckoutReviewRedirect(checkout.ready, bag.ready, bag.count, checkout.information);

  useEffect(() => {
    if (redirect) router.replace(redirect);
  }, [redirect, router]);

  if (!checkout.ready || !bag.ready || redirect) {
    const message = !checkout.ready || !bag.ready
      ? "Restoring your checkout details…"
      : redirect === CHECKOUT_REVIEW_LINKS.editBag
        ? "Your bag is empty. Returning to your bag…"
        : "Your checkout information needs attention. Returning to the form…";
    return (
      <main className="storefront-checkout-page">
        <p className="storefront-checkout-redirect" role="status">{message}</p>
      </main>
    );
  }

  const validation = validateCheckoutInformation(checkout.information);
  if (!validation.success) return null;

  const information = validation.data;
  const summary = buildCheckoutSummary(bag.items);

  return (
    <main className="storefront-checkout-page storefront-checkout-review">
      <nav className="storefront-checkout-breadcrumb" aria-label="Checkout progress">
        <Link href={CHECKOUT_REVIEW_LINKS.editBag}>Shopping bag</Link>
        <span aria-hidden="true">/</span>
        <Link href={CHECKOUT_REVIEW_LINKS.editInformation}>Your information</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="step">Review</span>
      </nav>

      <header className="storefront-checkout-heading">
        <p className="storefront-eyebrow">Fabrielle · Checkout</p>
        <h1>Review your details</h1>
        <p>Check your information and selection before continuing.</p>
      </header>

      <div className="storefront-checkout-review-layout">
        <div className="storefront-checkout-review-sections">
          <section className="storefront-checkout-review-section" aria-labelledby="review-contact-title">
            <div className="storefront-checkout-review-section__heading">
              <div>
                <p className="storefront-eyebrow">Contact and delivery</p>
                <h2 id="review-contact-title">Your information</h2>
              </div>
              <Link href={CHECKOUT_REVIEW_LINKS.editInformation}>Edit information</Link>
            </div>
            <dl className="storefront-checkout-review-details">
              <div><dt>Name</dt><dd>{information.fullName}</dd></div>
              <div><dt>Email</dt><dd>{information.email}</dd></div>
              <div><dt>Phone</dt><dd>{information.phone}</dd></div>
              <div className="storefront-checkout-review-details__address">
                <dt>Delivery address</dt>
                <dd>
                  <address>
                    {information.streetAddress}<br />
                    {information.city}, {information.stateProvince}{information.postalCode ? ` ${information.postalCode}` : ""}<br />
                    {information.country}
                  </address>
                </dd>
              </div>
              {information.deliveryInstructions ? (
                <div><dt>Delivery instructions</dt><dd>{information.deliveryInstructions}</dd></div>
              ) : null}
            </dl>
          </section>

          <section className="storefront-checkout-review-section" aria-labelledby="review-items-title">
            <div className="storefront-checkout-review-section__heading">
              <div>
                <p className="storefront-eyebrow">Your selection</p>
                <h2 id="review-items-title">Products</h2>
              </div>
              <Link href={CHECKOUT_REVIEW_LINKS.editBag}>Edit bag</Link>
            </div>
            <ul className="storefront-checkout-review-items">
              {summary.lines.map((line) => (
                <li className="storefront-checkout-review-item" key={line.variantId}>
                  <StorefrontImage
                    src={line.productImage}
                    alt={line.productName}
                    fallbackLabel={line.productName}
                    className="storefront-checkout-review-item__image"
                    sizes="(max-width: 760px) 80px, 96px"
                  />
                  <div className="storefront-checkout-review-item__copy">
                    <h3>{line.productName}</h3>
                    <p>{line.sizeType === "CUSTOM" ? "Custom sizing" : "Standard sizing"} · {line.sizeLabel}</p>
                    <p>Quantity {line.quantity} · {formatHomepagePrice(line.unitPrice)} each</p>
                  </div>
                  <strong>{formatHomepagePrice(shoppingBagCentsToDecimal(line.lineSubtotalCents))}</strong>
                </li>
              ))}
            </ul>
            <div className="storefront-checkout-review-subtotal">
              <span>Subtotal</span>
              <strong>{formatHomepagePrice(shoppingBagCentsToDecimal(summary.subtotalCents))}</strong>
            </div>
            <p className="storefront-checkout-review-note">
              Prices are display snapshots in USD. They must be revalidated before any future checkout.
            </p>
          </section>
        </div>

        <aside className="storefront-checkout-payment" aria-labelledby="payment-step-title">
          <p className="storefront-eyebrow">Next step</p>
          <h2 id="payment-step-title">Payment</h2>
          <button className="storefront-checkout-payment__button" disabled={!CHECKOUT_PAYMENT_SETUP_AVAILABLE} type="button">
            Continue to Payment
          </button>
          <p role="status">Payment setup coming soon.</p>
        </aside>
      </div>
    </main>
  );
}
