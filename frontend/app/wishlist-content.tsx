"use client";

import Link from "next/link";
import { formatUsd } from "@/lib/currency.mts";
import StorefrontImage from "./storefront-image";
import ProductCardPurchase from "./product-card-purchase";
import WishlistButton from "./wishlist-button";
import { useWishlist } from "./wishlist-provider";

export default function WishlistContent() {
  const { items, ready, clear } = useWishlist();

  if (!ready) return <main className="storefront-wishlist-page" role="status">Loading your wishlist…</main>;

  return (
    <main className="storefront-wishlist-page">
      <header className="storefront-wishlist-heading">
        <p className="storefront-eyebrow">Fabrielle · Your saved pieces</p>
        <h1>Your wishlist</h1>
        <p>Keep the pieces you love close while you decide.</p>
      </header>
      {items.length ? (
        <>
          <div className="storefront-wishlist-toolbar"><span>{items.length} {items.length === 1 ? "piece" : "pieces"} saved</span><button type="button" onClick={clear}>Clear wishlist</button></div>
          <div className="storefront-product-grid">
            {items.map((item) => (
              <article className="storefront-product" key={item.id}>
                <Link className="storefront-product__link" href={`/products/${encodeURIComponent(item.slug)}`}>
                  <StorefrontImage src={item.imageUrl} alt={item.name} fallbackLabel={item.name} fallbackStyle="editorial" className="storefront-product__image" sizes="(max-width: 600px) 46vw, (max-width: 1000px) 30vw, 22vw" />
                </Link>
                <div className="storefront-product__details">
                  <div className="storefront-product__title-row">
                    <Link className="storefront-product__name-link" href={`/products/${encodeURIComponent(item.slug)}`}><span className="storefront-product__name">{item.name}</span></Link>
                    <WishlistButton item={item} />
                  </div>
                  <span className="storefront-product__price">{formatUsd(item.price)}</span>
                </div>
                <ProductCardPurchase productId={item.id} productName={item.name} variants={item.variants} quickAdd />
              </article>
            ))}
          </div>
        </>
      ) : (
        <section className="storefront-wishlist-empty">
          <span aria-hidden="true">♡</span>
          <h2>Your wishlist is waiting.</h2>
          <p>Save the pieces you love and they’ll be gathered here.</p>
          <Link className="storefront-button" href="/collections">Explore the collection</Link>
        </section>
      )}
    </main>
  );
}
