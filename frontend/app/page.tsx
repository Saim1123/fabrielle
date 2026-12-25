import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { StorefrontAnnouncement, StorefrontFooter, StorefrontHeader } from "./storefront-chrome";
import StorefrontImage from "./storefront-image";
import ProductCardPurchase from "./product-card-purchase";
import WishlistButton from "./wishlist-button";
import { formatUsd } from "@/lib/currency.mts";
import { getHomepageCatalog } from "@/lib/homepage-catalog.mts";
import { prisma } from "@/lib/prisma";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const catalog = await getHomepageCatalog(prisma);
  const campaignImage = catalog.products[0]?.images[0]?.url;
  const image = campaignImage ? [{ url: campaignImage, alt: "Fabrielle ready-to-wear" }] : undefined;
  return {
    title: "Fabrielle | Pakistani Ready-to-Wear",
    description: "Pakistani womenswear, made for the moments that stay.",
    openGraph: {
      title: "Fabrielle | Pakistani Ready-to-Wear",
      description: "Pakistani womenswear, made for the moments that stay.",
      ...(siteUrl ? { url: siteUrl } : {}),
      siteName: "Fabrielle",
      type: "website",
      images: image,
    },
    twitter: { card: "summary_large_image", images: campaignImage ? [campaignImage] : undefined },
  };
}

export default function HomePage() {
  return (
    <Suspense fallback={<main className="storefront-shell"><div className="storefront-home-loading"><span className="storefront-wordmark">Fabrielle</span></div></main>}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  await connection();
  const catalog = await getHomepageCatalog(prisma);
  const heroImage = catalog.products[0]?.images[0] ?? null;
  const mobileHeroImage = catalog.products[0]?.images[1] ?? heroImage;
  const featuredImage = catalog.featuredCollection?.imageUrl
    ? { url: catalog.featuredCollection.imageUrl, altText: catalog.featuredCollection.name }
    : catalog.featuredCollection?.productImage ?? null;
  const storyCandidates = catalog.products.slice(1).flatMap((product) => product.images);
  const storyImage = storyCandidates.find((image) => image.url !== heroImage?.url && image.url !== featuredImage?.url)
    ?? storyCandidates.find((image) => image.url !== featuredImage?.url)
    ?? (heroImage?.url !== featuredImage?.url ? heroImage : null)
    ?? featuredImage;

  return (
    <main className="storefront-shell storefront-home">
      <StorefrontAnnouncement />
      <StorefrontHeader />

      <section className="storefront-hero" aria-labelledby="hero-title">
        {heroImage ? (
          <>
            <StorefrontImage
              src={heroImage.url}
              alt={heroImage.altText || catalog.products[0]?.name || "Fabrielle ready-to-wear"}
              fallbackLabel=""
              className="storefront-hero__image storefront-hero__image--desktop"
              sizes="(max-width: 760px) 100vw, 60vw"
              priority
            />
            <StorefrontImage
              src={mobileHeroImage?.url ?? heroImage.url}
              alt={mobileHeroImage?.altText || catalog.products[0]?.name || "Fabrielle ready-to-wear"}
              fallbackLabel=""
              className="storefront-hero__image storefront-hero__image--mobile"
              sizes="100vw"
              priority
            />
          </>
        ) : <div className="storefront-hero__image storefront-hero__image--empty" aria-hidden="true" />}
        <div className="storefront-hero__shade" aria-hidden="true" />
        <div className="storefront-hero__copy">
          <h1 id="hero-title"><span>Dress for the</span><span>moments that stay.</span></h1>
          <Link className="storefront-button" href="/collections">Shop the collection</Link>
        </div>
      </section>

      <section className="storefront-section storefront-arrivals" id="new-arrivals" aria-labelledby="arrivals-title">
        <div className="storefront-section__heading">
          <h2 id="arrivals-title">New arrivals</h2>
          <Link className="storefront-text-link" href="/collections">View all <span aria-hidden="true">↗</span></Link>
        </div>
        {catalog.products.length ? (
          <div className={`storefront-product-grid storefront-product-grid--count-${Math.min(catalog.products.length, 4)}`}>
            {catalog.products.map((product) => (
              <article className="storefront-product" key={product.id}>
                <Link className="storefront-product__link" href={`/products/${encodeURIComponent(product.slug)}`}>
                  <span className="storefront-product__media">
                    <StorefrontImage
                      src={product.images[0]?.url ?? product.images[1]?.url ?? null}
                      secondarySrc={product.images[1]?.url ?? null}
                      alt={product.images[0]?.altText || product.name}
                      secondaryAlt={product.images[1]?.altText || product.name}
                      fallbackLabel={product.name}
                      className="storefront-product__image"
                      fallbackStyle="editorial"
                      sizes={catalog.products.length === 2
                        ? "(max-width: 600px) 46vw, (max-width: 1000px) 45vw, 440px"
                        : "(max-width: 600px) 46vw, (max-width: 1000px) 45vw, (max-width: 1500px) 24vw, 350px"}
                    />
                  </span>
                </Link>
                <div className="storefront-product__details">
                  <div className="storefront-product__title-row">
                    <Link className="storefront-product__name-link" href={`/products/${encodeURIComponent(product.slug)}`}><span className="storefront-product__name">{product.name}</span></Link>
                    <WishlistButton item={{ id: product.id, slug: product.slug, name: product.name, price: product.price, imageUrl: product.images[0]?.url ?? null, variants: product.variants }} />
                  </div>
                  <span className="storefront-product__price">{formatUsd(product.price)}</span>
                </div>
                <ProductCardPurchase productId={product.id} productName={product.name} variants={product.variants} quickAdd />
              </article>
            ))}
          </div>
        ) : catalog.unavailable ? (
          <p className="storefront-empty-note" role="status">The collection is temporarily unavailable. Please visit again soon.</p>
        ) : null}
      </section>

      {catalog.featuredCollection ? (
        <section className="storefront-featured" aria-labelledby="featured-title">
          <div className="storefront-featured__visual">
            <StorefrontImage
              src={featuredImage?.url ?? null}
              alt={catalog.featuredCollection.imageUrl
                ? catalog.featuredCollection.name
                : catalog.featuredCollection.productImage?.altText || catalog.featuredCollection.name}
              fallbackLabel={catalog.featuredCollection.name}
              className="storefront-featured__image"
              sizes="(max-width: 760px) 100vw, 52vw"
            />
          </div>
          <div className="storefront-featured__copy">
            <h2 id="featured-title">{catalog.featuredCollection.name}</h2>
            {catalog.featuredCollection.description ? <p>{catalog.featuredCollection.description}</p> : null}
            <Link className="storefront-text-link" href={`/collections/${encodeURIComponent(catalog.featuredCollection.slug)}`}>
              Explore the collection <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </section>
      ) : null}

      {catalog.occasions.length > 0 ? (
        <section className="storefront-section storefront-occasions" id="occasions" aria-labelledby="occasions-title">
          <div className="storefront-section__heading"><h2 id="occasions-title">Shop by occasion</h2></div>
          <div className="storefront-occasion-grid">
            {catalog.occasions.map((occasion) => {
              const href = occasion.source === "collection"
                ? `/collections/${encodeURIComponent(occasion.slug)}`
                : `/categories/${encodeURIComponent(occasion.slug)}`;
              return (
                <Link className="storefront-occasion" href={href} key={`${occasion.source}:${occasion.id}`}>
                  <StorefrontImage
                    src={occasion.imageUrl}
                    alt={occasion.imageUrl ? occasion.name : ""}
                    fallbackLabel={occasion.name}
                    className="storefront-occasion__image"
                    sizes="(max-width: 760px) 50vw, 25vw"
                  />
                  <span className="storefront-occasion__name">{occasion.name}</span>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className={`storefront-about${storyImage ? "" : " storefront-about--text-only"}`} id="about" aria-labelledby="about-title">
        {storyImage ? (
          <StorefrontImage
            src={storyImage.url}
            alt={storyImage.altText || "Fabrielle ready-to-wear"}
            fallbackLabel=""
            className="storefront-about__image"
            sizes="(max-width: 760px) 100vw, 48vw"
          />
        ) : null}
        <div className="storefront-about__copy">
          <h2 id="about-title">Rooted in Pakistan. Made for your own occasions.</h2>
          <p>Fabrielle is a Pakistani womenswear ready-to-wear label.</p>
        </div>
      </section>

      <StorefrontFooter />
    </main>
  );
}
