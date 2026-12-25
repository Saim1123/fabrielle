"use client";

import Image from "next/image";
import { useState } from "react";

type StorefrontImageProps = {
  src: string | null;
  secondarySrc?: string | null;
  alt: string;
  secondaryAlt?: string;
  fallbackLabel: string;
  fallbackStyle?: "letter" | "editorial";
  className: string;
  sizes: string;
  priority?: boolean;
};

function isWebImageUrl(value: string | null): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export default function StorefrontImage({
  src,
  secondarySrc = null,
  alt,
  secondaryAlt = alt,
  fallbackLabel,
  fallbackStyle = "letter",
  className,
  sizes,
  priority = false,
}: StorefrontImageProps) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const isAvailable = isWebImageUrl(src) && failedSource !== src;

  return (
    <div className={`${className}${isWebImageUrl(secondarySrc) ? " has-secondary-image" : ""}`}>
      {isAvailable ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          unoptimized
          onError={() => setFailedSource(src)}
        />
      ) : (
        fallbackStyle === "editorial" ? (
          <span className="storefront-image-fallback" aria-hidden="true">
            <span className="storefront-image-fallback__rule" />
            <small>Fabrielle</small>
            <strong>{fallbackLabel}</strong>
            <small>Ready to wear</small>
          </span>
        ) : <span aria-hidden="true">{fallbackLabel.trim().charAt(0).toUpperCase() || "F"}</span>
      )}
      {isWebImageUrl(secondarySrc) && failedSource !== secondarySrc ? (
        <Image
          src={secondarySrc}
          alt={secondaryAlt}
          fill
          sizes={sizes}
          unoptimized
          aria-hidden="true"
          className="storefront-image-secondary"
          onError={() => setFailedSource(secondarySrc)}
        />
      ) : null}
    </div>
  );
}
