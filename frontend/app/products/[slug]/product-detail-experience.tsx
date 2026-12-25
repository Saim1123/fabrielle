"use client";

import Link from "next/link";
import { useState } from "react";

import { formatUsd } from "@/lib/currency.mts";
import { getPublicProductPrice, type PublicProduct } from "@/lib/public-product.mts";
import type { NewShoppingBagItem } from "@/lib/shopping-bag.mts";
import StorefrontImage from "@/app/storefront-image";
import { useShoppingBag } from "@/app/shopping-bag-provider";
import WishlistButton from "@/app/wishlist-button";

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

  const standard = product.variants.filter((variant) => variant.sizeType === "STANDARD");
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
      <span>{variant.sizeLabel}</span>
      {!variant.available ? <span className="storefront-product-detail__sold-out">Unavailable</span> : null}
    </button>
  );
}

export default function ProductDetailExperience({ product }: { product: PublicProduct }) {
  const [activeImageId, setActiveImageId] = useState<string | null>(product.images[0]?.id ?? null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [addPending, setAddPending] = useState(false);
  const [bagMessage, setBagMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const { addItem, ready } = useShoppingBag();
  const activeImage = product.images.find((image) => image.id === activeImageId) ?? product.images[0] ?? null;
  const selectedVariant = product.variants.find((variant) => variant.id === selectedVariantId) ?? null;
  const currentPrice = getPublicProductPrice(product, selectedVariantId);
  const compareAtPrice = product.compareAtPrice;
  const showCompareAt = compareAtPrice !== null && Number(compareAtPrice) > Number(currentPrice);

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

      const addResult = addItem({ ...result.item, quantity }, {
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
    } catch {
      setBagMessage({ kind: "error", text: "We could not add this piece. Please try again." });
    } finally {
      setAddPending(false);
    }
  }

  return (
    <main className="storefront-product-detail-page">
      <nav className="storefront-product-detail__breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        <span aria-hidden="true">/</span>
        {product.category ? (
          <>
            <Link href={`/categories/${encodeURIComponent(product.category.slug)}`}>{product.category.name}</Link>
            <span aria-hidden="true">/</span>
          </>
        ) : null}
        <span aria-current="page">{product.name}</span>
      </nav>

      <section className="storefront-product-detail" aria-labelledby="product-detail-title">
        <div className="storefront-product-detail__gallery">
          <StorefrontImage
            src={activeImage?.url ?? null}
            alt={activeImage?.altText || product.name}
            fallbackLabel={product.name}
            className="storefront-product-detail__main-image"
            sizes="(max-width: 760px) 100vw, 55vw"
            priority
          />
          {activeImage?.isPrimary ? <span className="storefront-product-detail__image-note">Primary image</span> : null}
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
            {showCompareAt ? <s className="storefront-product-detail__compare-price">{formatUsd(compareAtPrice)}</s> : null}
          </div>
          {selectedVariant?.priceOverride ? (
            <span className="storefront-product-detail__price-note">Price reflects the selected size.</span>
          ) : null}

          {product.shortDescription ? <p className="storefront-product-detail__short-description">{product.shortDescription}</p> : null}

          <div className="storefront-product-detail__selection">
            <ProductAvailability
              product={product}
              selectedVariantId={selectedVariantId}
              onSelect={selectVariant}
            />
            {product.variants.length > 0 && !product.variants.some((variant) => variant.available) ? (
              <p className="storefront-product-detail__unavailable-note" role="status">All listed sizes are currently unavailable.</p>
            ) : null}
            {product.variants.some((variant) => variant.available) ? (
              <>
                {!selectedVariant ? (
                  <p className="storefront-product-detail__choose-note">Select an available size to continue.</p>
                ) : null}
                <label className="storefront-product-detail__quantity">
                  <span>Quantity</span>
                  <input aria-label="Quantity" type="number" min={1} max={99} value={quantity} onChange={(event) => {
                    const next = Number(event.target.value);
                    if (Number.isInteger(next) && next >= 1 && next <= 99) setQuantity(next);
                  }} />
                </label>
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

          {product.description ? <div className="storefront-product-detail__description">{product.description}</div> : null}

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
                        <Link href={`/collections/${encodeURIComponent(collection.slug)}`}>{collection.name}</Link>
                      </span>
                    ))}
                  </span>
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
