"use client";

import { useState } from "react";
import Link from "next/link";
import StorefrontImage from "./storefront-image";

export default function ProductCardMedia({
  href,
  name,
  image,
  secondaryImage,
  sizes,
}: {
  href: string;
  name: string;
  image: { url: string; altText?: string | null } | null;
  secondaryImage?: { url: string; altText?: string | null } | null;
  sizes: string;
}) {
  const [showSecondary, setShowSecondary] = useState(false);
  return <div className="storefront-product-media">
    <Link className="storefront-product__link" href={href}>
      <StorefrontImage
        src={image?.url ?? null}
        secondarySrc={secondaryImage?.url ?? null}
        alt={image?.altText || name}
        secondaryAlt={secondaryImage?.altText || name}
        fallbackLabel={name}
        fallbackStyle="editorial"
        className={`storefront-product__image${showSecondary ? " is-secondary-visible" : ""}`}
        sizes={sizes}
      />
    </Link>
    {secondaryImage ? <button
      className="storefront-product-photo-toggle"
      type="button"
      aria-label={`${showSecondary ? "Show first" : "Show second"} photo of ${name}`}
      aria-pressed={showSecondary}
      onClick={() => setShowSecondary((value) => !value)}
    ><span aria-hidden="true">{showSecondary ? "1" : "2"}</span></button> : null}
  </div>;
}
