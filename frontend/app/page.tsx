import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import StorefrontImage from "./storefront-image";
import { formatHomepagePrice, getHomepageCatalog } from "@/lib/homepage-catalog.mts";
import { prisma } from "@/lib/prisma";

const heroImage =
  "https://images.unsplash.com/photo-1719266316951-167a6ee11423?auto=format&fit=crop&fm=jpg&ixlib=rb-4.1.0&q=78&w=2000";

export default function HomePage() {
  return (
    <Suspense fallback={<main className="storefront-shell"><div className="storefront-home-loading"><span className="storefront-wordmark">Fabrielle</span><p>Preparing the collection…</p></div></main>}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  await connection();
  const catalog = await getHomepageCatalog(prisma);

  return (
    <main className="storefront-shell">
      <div className="storefront-announcement">
        <p>A considered wardrobe for the moments that matter</p>
      </div>

      <header className="storefront-header">
        <div className="storefront-header__inner">
          <details className="storefront-mobile-menu">
            <summary aria-label="Open navigation menu">
              <span className="storefront-menu-mark" aria-hidden="true"><i /><i /></span>
              <span>Menu</span>
            </summary>
            <nav className="storefront-mobile-menu__panel" aria-label="Mobile navigation">
              <Link href="#new-arrivals">Shop</Link>
              <Link href="#occasions">By Occasion</Link>
              <Link href="#about">About</Link>
              <Link href="/search">Search</Link>
              <Link href="/account">Account</Link>
              <Link href="/bag">Shopping bag</Link>
            </nav>
          </details>

          <Link className="storefront-wordmark" href="/" aria-label="Fabrielle home">Fabrielle</Link>

          <nav className="storefront-main-nav" aria-label="Main navigation">
            <Link href="#new-arrivals">Shop</Link>
            <Link href="#occasions">By Occasion</Link>
            <Link href="#about">About</Link>
          </nav>

          <nav className="storefront-utilities" aria-label="Your account and bag">
            <Link href="/search">Search</Link>
            <Link href="/account">Account</Link>
            <Link href="/bag">Bag</Link>
          </nav>
        </div>
      </header>

      <section className="storefront-hero" aria-labelledby="hero-title">
        <div className="storefront-hero__copy">
          <p className="storefront-eyebrow">Pakistani ready-to-wear</p>
          <h1 id="hero-title">Dress for the moments that stay.</h1>
          <p className="storefront-hero__description">
            Considered womenswear for celebrations, gatherings and the everyday chapters in between.
          </p>
          <Link className="storefront-button" href="#new-arrivals">
            Shop the collection <span aria-hidden="true">↗</span>
          </Link>
          <span className="storefront-hero__note">A point of view, made to be lived in.</span>
        </div>
        <div className="storefront-hero__visual">
          <StorefrontImage
            src={heroImage}
            alt="Editorial portrait of a South Asian woman in a traditional sari"
            fallbackLabel="Fabrielle"
            className="storefront-hero__image"
            sizes="(max-width: 760px) 100vw, 58vw"
            priority
          />
          <a
            className="storefront-photo-credit"
            href="https://unsplash.com/photos/a-woman-in-a-sari-smiling-for-the-camera-9n8cCXM7Ti4"
            target="_blank"
            rel="noreferrer"
          >
            Portrait by Subhra Jyoti Paul / Unsplash
          </a>
        </div>
      </section>

      <section className="storefront-section storefront-occasions" id="occasions" aria-labelledby="occasions-title">
        <div className="storefront-section__heading">
          <div>
            <p className="storefront-eyebrow">A wardrobe for every gathering</p>
            <h2 id="occasions-title">Shop by occasion</h2>
          </div>
          <p>Find a considered look for the days you will remember.</p>
        </div>

        {catalog.occasions.length ? (
          <div className="storefront-occasion-grid">
            {catalog.occasions.map((occasion) => {
              const href = occasion.source === "collection"
                ? "/collections/" + encodeURIComponent(occasion.slug)
                : "/categories/" + encodeURIComponent(occasion.slug);
              return (
                <Link className="storefront-occasion" href={href} key={occasion.source + ":" + occasion.id}>
                  <StorefrontImage
                    src={occasion.imageUrl}
                    alt={occasion.imageUrl ? occasion.name + " occasion edit" : ""}
                    fallbackLabel={occasion.name}
                    className="storefront-occasion__image"
                    sizes="(max-width: 760px) 88vw, 45vw"
                  />
                  <span className="storefront-occasion__details">
                    <span className="storefront-eyebrow">{occasion.source === "collection" ? "Collection" : "Category"}</span>
                    <span className="storefront-occasion__name">{occasion.name}</span>
                    {occasion.description ? <span className="storefront-occasion__description">{occasion.description}</span> : null}
                    <span className="storefront-occasion__link">Explore the edit <span aria-hidden="true">↗</span></span>
                  </span>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="storefront-catalog-note" role={catalog.unavailable ? "status" : undefined}>
            <span className="storefront-catalog-note__rule" aria-hidden="true" />
            <p>
              {catalog.unavailable
                ? "Occasion edits are temporarily unavailable. Please visit again soon."
                : "Mehndi and Nikah edits will appear here as they are added to the collection."}
            </p>
          </div>
        )}
      </section>

      <section className="storefront-section storefront-arrivals" id="new-arrivals" aria-labelledby="arrivals-title">
        <div className="storefront-section__heading storefront-section__heading--arrivals">
          <div>
            <p className="storefront-eyebrow">Just added</p>
            <h2 id="arrivals-title">New arrivals</h2>
          </div>
          <p>Fresh pieces from the Fabrielle collection.</p>
        </div>

        {catalog.products.length ? (
          <div className="storefront-product-grid">
            {catalog.products.map((product, index) => (
              <Link className="storefront-product" href={"/products/" + encodeURIComponent(product.slug)} key={product.id}>
                <StorefrontImage
                  src={product.image?.url ?? null}
                  alt={product.image?.altText || product.name}
                  fallbackLabel={product.name}
                  className="storefront-product__image"
                  sizes="(max-width: 560px) 46vw, (max-width: 900px) 30vw, 22vw"
                  priority={index < 2}
                />
                <span className="storefront-product__details">
                  <span className="storefront-product__name">{product.name}</span>
                  {product.shortDescription ? <span className="storefront-product__description">{product.shortDescription}</span> : null}
                  <span className="storefront-product__price">{formatHomepagePrice(product.price)}</span>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="storefront-catalog-note storefront-catalog-note--arrivals" role={catalog.unavailable ? "status" : undefined}>
            <span className="storefront-catalog-note__rule" aria-hidden="true" />
            <p>
              {catalog.unavailable
                ? "New arrivals are temporarily unavailable. Please return shortly."
                : "New arrivals will be shown here as the collection grows."}
            </p>
          </div>
        )}
      </section>

      <section className="storefront-featured" aria-labelledby="featured-title">
        {catalog.featuredCollection ? (
          <>
            <div className="storefront-featured__visual">
              <StorefrontImage
                src={catalog.featuredCollection.imageUrl ?? catalog.featuredCollection.productImage?.url ?? null}
                alt={catalog.featuredCollection.imageUrl
                  ? catalog.featuredCollection.name + " collection"
                  : catalog.featuredCollection.productImage?.altText || catalog.featuredCollection.name}
                fallbackLabel={catalog.featuredCollection.name}
                className="storefront-featured__image"
                sizes="(max-width: 760px) 100vw, 50vw"
              />
            </div>
            <div className="storefront-featured__copy">
              <p className="storefront-eyebrow">The collection</p>
              <h2 id="featured-title">{catalog.featuredCollection.name}</h2>
              {catalog.featuredCollection.description ? <p>{catalog.featuredCollection.description}</p> : null}
              <Link className="storefront-text-link" href={"/collections/" + encodeURIComponent(catalog.featuredCollection.slug)}>
                Discover the collection <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </>
        ) : (
          <div className="storefront-featured__fallback">
            <p className="storefront-eyebrow">The collection</p>
            <h2 id="featured-title">A new story, in its own time.</h2>
            <p>
              {catalog.unavailable
                ? "Collection details are temporarily unavailable. Please visit again soon."
                : "Featured edits will find their place here as the Fabrielle collection takes shape."}
            </p>
          </div>
        )}
      </section>

      <section className="storefront-about" id="about" aria-labelledby="about-title">
        <p className="storefront-eyebrow">The Fabrielle point of view</p>
        <h2 id="about-title">Rooted in Pakistan.<br />Made for your own occasions.</h2>
        <p>
          Fabrielle is a Pakistani womenswear label bringing considered ready-to-wear to the moments that matter.
        </p>
      </section>

      <section className="storefront-newsletter" aria-labelledby="newsletter-title">
        <div>
          <p className="storefront-eyebrow">A note from Fabrielle</p>
          <h2 id="newsletter-title">Stay close to what’s new.</h2>
        </div>
        <div className="storefront-newsletter__form" aria-describedby="newsletter-note">
          <label className="storefront-sr-only" htmlFor="newsletter-email">Email address</label>
          <input id="newsletter-email" type="email" placeholder="Your email address" disabled />
          <button type="button" disabled>Coming soon</button>
          <p id="newsletter-note">Newsletter sign-up is not open yet.</p>
        </div>
      </section>

      <footer className="storefront-footer">
        <div className="storefront-footer__brand">
          <Link className="storefront-wordmark" href="/">Fabrielle</Link>
          <p>Pakistani ready-to-wear, for the moments that matter.</p>
        </div>
        <nav className="storefront-footer__nav" aria-label="Footer navigation">
          <Link href="#new-arrivals">Shop</Link>
          <Link href="#occasions">By Occasion</Link>
          <Link href="#about">About</Link>
          <Link href="/search">Search</Link>
        </nav>
        <p className="storefront-footer__copyright">© {new Date().getFullYear()} Fabrielle</p>
      </footer>
    </main>
  );
}
