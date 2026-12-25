"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { formatUsd } from "@/lib/currency.mts";
import { getPublicProductPrice, type PublicProduct } from "@/lib/public-product.mts";
import type { NewShoppingBagItem } from "@/lib/shopping-bag.mts";
import StorefrontImage from "@/app/storefront-image";
import { useShoppingBag } from "@/app/shopping-bag-provider";
import WishlistButton from "@/app/wishlist-button";
import ProductCardPurchase from "@/app/product-card-purchase";
import ProductCardMedia from "@/app/product-card-media";
import type { PublicBrowseProduct } from "@/lib/public-browse.mts";

function ProductAvailability({
  product,
  selectedVariantId,
  onSelect,
}: {
  product: PublicProduct;
  selectedVariantId: string | null;
  onSelect: (variantId: string) => void;
}) {
  if (!product.variants.length) {
    return <p className="storefront-product-detail__availability">Sizing options will be listed here when available.</p>;
  }

  const standard = product.variants.filter((variant) => variant.sizeType === "STANDARD").sort((left, right) => sizeOrder(left.sizeLabel) - sizeOrder(right.sizeLabel));
  const custom = product.variants.filter((variant) => variant.sizeType === "CUSTOM");
  const groups = [
    { title: "Standard sizing", variants: standard },
    { title: "Custom sizing", variants: custom },
  ].filter((group) => group.variants.length > 0);

  return (
    <fieldset className="storefront-product-detail__sizes">
      <legend>Choose a size</legend>
      {groups.map((group) => (
        <div className="storefront-product-detail__size-group" key={group.title}>
          <span className="storefront-product-detail__size-label">{group.title}</span>
          <div className="storefront-product-detail__size-options">
            {group.variants.map((variant) => (
              <SizeOption
                key={variant.id}
                variant={variant}
                selected={selectedVariantId === variant.id}
                onSelect={onSelect}
              />
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  );
}

function sizeOrder(label: string) {
  const normalized = label.trim().toLowerCase();
  if (normalized === "s" || normalized === "small") return 0;
  if (normalized === "m" || normalized === "medium") return 1;
  if (normalized === "l" || normalized === "large") return 2;
  return 3;
}

function displaySizeLabel(label: string, sizeType: "STANDARD" | "CUSTOM") {
  if (sizeType !== "STANDARD") return label;
  const normalized = label.trim().toLowerCase();
  if (normalized === "small") return "S";
  if (normalized === "medium") return "M";
  if (normalized === "large") return "L";
  return label;
}

function readableCopy(value: string) {
  return value.replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").trim();
}

function conciseCopy(value: string) {
  const copy = readableCopy(value);
  if (copy.length <= 360) return copy;
  const boundary = copy.slice(0, 360).lastIndexOf(". ");
  return `${copy.slice(0, boundary > 180 ? boundary + 1 : 357).trimEnd()}…`;
}

function SizeOption({
  variant,
  selected,
  onSelect,
}: {
  variant: PublicProduct["variants"][number];
  selected: boolean;
  onSelect: (variantId: string) => void;
}) {
  return (
    <button
      aria-label={`${variant.sizeLabel}${variant.available ? "" : ", unavailable"}`}
      aria-pressed={selected}
      className={[
        "storefront-product-detail__size-option",
        selected ? "is-selected" : "",
        variant.available ? "" : "is-unavailable",
      ].filter(Boolean).join(" ")}
      disabled={!variant.available}
      onClick={() => onSelect(variant.id)}
      type="button"
    >
      <span>{displaySizeLabel(variant.sizeLabel, variant.sizeType)}</span>
      {!variant.available ? <span className="storefront-product-detail__sold-out">Unavailable</span> : null}
    </button>
  );
}

export default function ProductDetailExperience({ product, relatedProducts = [] }: { product: PublicProduct; relatedProducts?: PublicBrowseProduct[] }) {
  const [activeImageId, setActiveImageId] = useState<string | null>(product.images[0]?.id ?? null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [addPending, setAddPending] = useState(false);
  const [bagMessage, setBagMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const zoomCloseRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const { addItem, ready } = useShoppingBag();
  const activeImage = product.images.find((image) => image.id === activeImageId) ?? product.images[0] ?? null;
  const selectedVariant = product.variants.find((variant) => variant.id === selectedVariantId) ?? null;
  const currentPrice = getPublicProductPrice(product, selectedVariantId);
  const description = conciseCopy(product.shortDescription || product.description || "");
  const fullDescription = readableCopy([product.shortDescription, product.description].filter(Boolean).join(" "));
  const hasCopyMismatch = /\b3\s*[- ]?piece\b/i.test(fullDescription)
    && product.collections.some((collection) => /\b2\s*piece\b/i.test(collection.name));

  function selectVariant(variantId: string) {
    setSelectedVariantId(variantId);
    setBagMessage(null);
  }

  async function addSelectedVariant() {
    if (!selectedVariant || !selectedVariant.available || addPending || !ready) return;
    setAddPending(true);
    setBagMessage(null);

    try {
      const response = await fetch("/api/bag/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id, variantId: selectedVariant.id }),
      });

      if (!response.ok) {
        setBagMessage({
          kind: "error",
          text: response.status === 404
            ? "This piece is no longer available. Please return to the collection."
            : response.status === 409
              ? "This size is no longer available. Please choose another."
              : "We could not add this piece. Please try again.",
        });
        return;
      }

      const result = await response.json() as {
        item?: NewShoppingBagItem;
        productActive?: boolean;
        variantAvailable?: boolean;
      };
      if (!result.item) {
        setBagMessage({ kind: "error", text: "We could not add this piece. Please try again." });
        return;
      }

      const addResult = addItem({ ...result.item, quantity: 1 }, {
        productActive: result.productActive === true,
        variantAvailable: result.variantAvailable === true,
      });
      if (!addResult.ok) {
        const text = addResult.reason === "quantity-limit"
          ? "The maximum quantity for this size is already in your bag."
          : "We could not add this size to your bag. Please try again.";
        setBagMessage({ kind: "error", text });
        return;
      }

      setBagMessage({ kind: "success", text: "Added to your bag." });
      window.dispatchEvent(new Event("fabrielle:open-bag-drawer"));
    } catch {
      setBagMessage({ kind: "error", text: "We could not add this piece. Please try again." });
    } finally {
      setAddPending(false);
    }
  }

  const moveGallery = useCallback((step: number) => {
    if (product.images.length < 2) return;
    setActiveImageId((currentId) => {
      const currentIndex = product.images.findIndex((image) => image.id === currentId);
      const nextIndex = (currentIndex + step + product.images.length) % product.images.length;
      return product.images[nextIndex]?.id ?? null;
    });
  }, [product.images]);

  useEffect(() => {
    if (!zoomOpen) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    zoomCloseRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setZoomOpen(false);
      if (event.key === "ArrowRight") moveGallery(1);
      if (event.key === "ArrowLeft") moveGallery(-1);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [zoomOpen, moveGallery]);

  return (
    <main className="storefront-product-detail-page">
      <nav className="storefront-product-detail__breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        <span aria-hidden="true">/</span>
        {product.category ? (
          <>
            <Link href={`/categories/${encodeURIComponent(product.category.slug)}`}>{readableCopy(product.category.name)}</Link>
            <span aria-hidden="true">/</span>
          </>
        ) : null}
        <span aria-current="page">{product.name}</span>
      </nav>

      <section className="storefront-product-detail" aria-labelledby="product-detail-title">
        <div className="storefront-product-detail__gallery">
          <div
            className="storefront-product-detail__image-stage"
            onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }}
            onTouchEnd={(event) => {
              const endX = event.changedTouches[0]?.clientX;
              if (touchStartX.current !== null && endX !== undefined && Math.abs(endX - touchStartX.current) > 48) moveGallery(endX < touchStartX.current ? 1 : -1);
              touchStartX.current = null;
            }}
          >
            <StorefrontImage
              src={activeImage?.url ?? null}
              alt={activeImage?.altText || product.name}
              fallbackLabel={product.name}
              fallbackStyle="editorial"
              className="storefront-product-detail__main-image"
              sizes="(max-width: 760px) 100vw, 55vw"
              priority
            />
            <button className="storefront-product-detail__zoom-button" type="button" onClick={() => setZoomOpen(true)} aria-label={`Zoom image of ${product.name}`}>View larger</button>
            {product.images.length > 1 ? <span className="storefront-product-detail__gallery-count" aria-live="polite">{product.images.findIndex((image) => image.id === activeImage?.id) + 1} / {product.images.length}</span> : null}
          </div>
          {product.images.length > 1 ? (
            <div className="storefront-product-detail__thumbnails" aria-label="Product images">
              {product.images.map((image, index) => (
                <button
                  aria-label={`Show image ${index + 1} of ${product.images.length}`}
                  aria-pressed={activeImage?.id === image.id}
                  className="storefront-product-detail__thumbnail-button"
                  key={image.id}
                  onClick={() => setActiveImageId(image.id)}
                  type="button"
                >
                  <StorefrontImage
                    src={image.url}
                    alt=""
                    fallbackLabel={product.name}
                    className="storefront-product-detail__thumbnail"
                    sizes="90px"
                  />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="storefront-product-detail__information">
          <p className="storefront-eyebrow">Fabrielle · Ready to wear</p>
          <div className="storefront-product-detail__title-row">
            <h1 id="product-detail-title">{product.name}</h1>
            <WishlistButton item={{
              id: product.id,
              slug: product.slug,
              name: product.name,
              price: product.price,
              imageUrl: product.images[0]?.url ?? null,
              variants: product.variants.map(({ id, sizeType, sizeLabel, available }) => ({ id, sizeType, sizeLabel, available })),
            }} />
          </div>
          <div className="storefront-product-detail__price-line" aria-live="polite">
            <span className="storefront-product-detail__price">{formatUsd(currentPrice)}</span>
          </div>
          {selectedVariant?.priceOverride ? (
            <span className="storefront-product-detail__price-note">Price reflects the selected size.</span>
          ) : null}

          {description ? <p className="storefront-product-detail__short-description">{description}</p> : null}

          <div className="storefront-product-detail__selection">
            <ProductAvailability
              product={product}
              selectedVariantId={selectedVariantId}
              onSelect={selectVariant}
            />
            {product.variants.length > 0 && !product.variants.some((variant) => variant.available) ? (
              <p className="storefront-product-detail__unavailable-note" role="status">Sold out</p>
            ) : null}
            {product.variants.some((variant) => variant.available) ? (
              <>
                {!selectedVariant ? (
                  <p className="storefront-product-detail__choose-note">Select an available size to continue.</p>
                ) : null}
                <button
                  className="storefront-product-detail__add-button"
                  disabled={!ready || !selectedVariant?.available || addPending}
                  onClick={addSelectedVariant}
                  type="button"
                >
                  {addPending ? "Adding…" : "Add to Bag"}
                </button>
                {bagMessage ? (
                  <p className={`storefront-product-detail__bag-message is-${bagMessage.kind}`} role={bagMessage.kind === "error" ? "alert" : "status"}>
                    {bagMessage.text}
                    {bagMessage.kind === "success" ? <> <Link href="/bag">View bag</Link></> : null}
                  </p>
                ) : null}
              </>
            ) : null}
          </div>

          {hasCopyMismatch ? <p className="storefront-product-detail__data-note" role="note">Please confirm this detail: the product copy says “3-piece” while its collection is “2 Piece Suit”.</p> : null}

          <div className="storefront-product-detail__accordions">
            <details><summary>What’s included</summary><p>Details to be provided by Fabrielle.</p></details>
            <details><summary>Fabric &amp; care</summary><p>Fabric and care details to be provided by Fabrielle.</p></details>
            <details><summary>Size guide</summary><p>Measurements in inches and centimetres to be provided by Fabrielle.</p></details>
            <details><summary>Delivery &amp; returns</summary><p>Delivery and returns details to be provided by Fabrielle.</p></details>
          </div>

          {product.category || product.collections.length ? (
            <div className="storefront-product-detail__catalog-links">
              {product.category ? (
                <p>
                  <span>Category</span>
                  <Link href={`/categories/${encodeURIComponent(product.category.slug)}`}>{product.category.name}</Link>
                </p>
              ) : null}
              {product.collections.length ? (
                <p>
                  <span>{product.collections.length === 1 ? "Collection" : "Collections"}</span>
                  <span className="storefront-product-detail__collection-links">
                    {product.collections.map((collection, index) => (
                      <span key={collection.slug}>
                        {index > 0 ? ", " : ""}
                        <Link href={`/collections/${encodeURIComponent(collection.slug)}`}>{readableCopy(collection.name)}</Link>
                      </span>
                    ))}
                  </span>
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      {relatedProducts.length ? <section className="storefront-product-related" aria-labelledby="related-pieces-title">
        <div className="storefront-section__heading"><h2 id="related-pieces-title">Related pieces</h2></div>
        <div className={`storefront-product-grid storefront-product-grid--count-${Math.min(relatedProducts.length, 4)}`}>
          {relatedProducts.map((related) => <article className="storefront-product" key={related.id}>
            <ProductCardMedia href={`/products/${encodeURIComponent(related.slug)}`} name={related.name} image={related.image} secondaryImage={related.secondaryImage} sizes="(max-width: 600px) 46vw, (max-width: 1000px) 30vw, 22vw" />
            <div className="storefront-product__details"><div className="storefront-product__title-row">
              <Link className="storefront-product__name-link" href={`/products/${encodeURIComponent(related.slug)}`}><span className="storefront-product__name">{related.name}</span></Link>
              <WishlistButton item={{ id: related.id, slug: related.slug, name: related.name, price: related.price, imageUrl: related.image?.url ?? null, variants: related.variants }} />
            </div><span className="storefront-product__price">{formatUsd(related.price)}</span></div>
            <ProductCardPurchase productId={related.id} productName={related.name} variants={related.variants} quickAdd />
          </article>)}
        </div>
      </section> : null}

      {product.variants.some((variant) => variant.available) ? <div className="storefront-product-sticky-add">
        <div><span>{formatUsd(currentPrice)}</span><small>{selectedVariant ? displaySizeLabel(selectedVariant.sizeLabel, selectedVariant.sizeType) : "Choose a size"}</small></div>
        <button type="button" disabled={!ready || !selectedVariant?.available || addPending} onClick={() => void addSelectedVariant()}>{addPending ? "Adding…" : "Add to bag"}</button>
      </div> : null}

      {zoomOpen ? <div className="storefront-product-zoom" role="dialog" aria-modal="true" aria-label={`Image of ${product.name}`} onClick={(event) => { if (event.target === event.currentTarget) setZoomOpen(false); }}>
        <button ref={zoomCloseRef} className="storefront-product-zoom__close" type="button" aria-label="Close enlarged image" onClick={() => setZoomOpen(false)}>Close</button>
        {product.images.length > 1 ? <button className="storefront-product-zoom__previous" type="button" aria-label="Previous image" onClick={() => moveGallery(-1)}>←</button> : null}
        <StorefrontImage src={activeImage?.url ?? null} alt={activeImage?.altText || product.name} fallbackLabel={product.name} fallbackStyle="editorial" className="storefront-product-zoom__image" sizes="100vw" />
        {product.images.length > 1 ? <button className="storefront-product-zoom__next" type="button" aria-label="Next image" onClick={() => moveGallery(1)}>→</button> : null}
      </div> : null}
    </main>
  );
}
