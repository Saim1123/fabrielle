"use client";

import Link from "next/link";

import StorefrontImage from "@/app/storefront-image";
import { useShoppingBag } from "@/app/shopping-bag-provider";
import { formatHomepagePrice } from "@/lib/homepage-catalog.mts";
import {
  calculateShoppingBagLineCents,
  MAX_BAG_QUANTITY,
  shoppingBagCentsToDecimal,
} from "@/lib/shopping-bag.mts";

function formatCents(cents: number): string {
  return formatHomepagePrice(shoppingBagCentsToDecimal(cents));
}

export default function BagContent() {
  const { items, count, subtotalCents, ready, setQuantity, removeItem, clear } = useShoppingBag();

  if (!ready) {
    return <main className="storefront-bag-page"><p className="storefront-bag-state" role="status">Restoring your bag…</p></main>;
  }

  if (!items.length) {
    return (
      <main className="storefront-bag-page storefront-bag-page--empty">
        <p className="storefront-eyebrow">Fabrielle · Shopping bag</p>
        <h1>Your bag is waiting.</h1>
        <p>Explore the collection and find a piece for the moments ahead.</p>
        <Link className="storefront-button" href="/collections">
          Discover the collection <span aria-hidden="true">↗</span>
        </Link>
      </main>
    );
  }

  return (
    <main className="storefront-bag-page">
      <div className="storefront-bag-heading">
        <div>
          <p className="storefront-eyebrow">Fabrielle · Shopping bag</p>
          <h1>Your selection</h1>
          <p>{count} {count === 1 ? "piece" : "pieces"} in your bag</p>
        </div>
        <button className="storefront-bag-clear" onClick={clear} type="button">Clear bag</button>
      </div>

      <div className="storefront-bag-layout">
        <ul className="storefront-bag-items" aria-label="Items in your bag">
          {items.map((item) => (
            <li className="storefront-bag-item" key={item.variantId}>
              <StorefrontImage
                src={item.productImage}
                alt={item.productName}
                fallbackLabel={item.productName}
                className="storefront-bag-item__image"
                sizes="(max-width: 600px) 27vw, 120px"
              />
              <div className="storefront-bag-item__information">
                <h2>{item.productName}</h2>
                <p>{item.sizeType === "CUSTOM" ? "Custom sizing" : "Standard sizing"} · {item.sizeLabel}</p>
                <span className="storefront-bag-item__unit-price">{formatHomepagePrice(item.unitPrice)} each</span>
                <div className="storefront-bag-item__controls">
                  <div className="storefront-bag-quantity" aria-label={`Quantity for ${item.productName}`}>
                    <button
                      aria-label={`Decrease ${item.productName} quantity`}
                      disabled={item.quantity <= 1}
                      onClick={() => setQuantity(item.variantId, item.quantity - 1)}
                      type="button"
                    >−</button>
                    <span aria-live="polite">{item.quantity}</span>
                    <button
                      aria-label={`Increase ${item.productName} quantity`}
                      disabled={item.quantity >= MAX_BAG_QUANTITY}
                      onClick={() => setQuantity(item.variantId, item.quantity + 1)}
                      type="button"
                    >+</button>
                  </div>
                  <button className="storefront-bag-item__remove" onClick={() => removeItem(item.variantId)} type="button">
                    Remove
                  </button>
                </div>
              </div>
              <span className="storefront-bag-item__subtotal">{formatCents(calculateShoppingBagLineCents(item))}</span>
            </li>
          ))}
        </ul>

        <aside className="storefront-bag-summary" aria-labelledby="bag-summary-title">
          <h2 id="bag-summary-title">Summary</h2>
          <p><span>Subtotal</span><strong>{formatCents(subtotalCents)}</strong></p>
          <span className="storefront-bag-summary__note">
            Prices are display snapshots in USD. They must be revalidated before any future checkout.
          </span>
          <Link className="storefront-bag-summary__checkout" href="/checkout">Continue to checkout <span aria-hidden="true">↗</span></Link>
          <Link className="storefront-bag-summary__continue" href="/collections">Continue shopping</Link>
        </aside>
      </div>
    </main>
  );
}
