"use client";

import Image from "next/image";
import { useState } from "react";

type StorefrontImageProps = {
  src: string | null;
  alt: string;
  fallbackLabel: string;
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
  alt,
  fallbackLabel,
  className,
  sizes,
  priority = false,
}: StorefrontImageProps) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const isAvailable = isWebImageUrl(src) && failedSource !== src;

  return (
    <div className={className}>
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
        <span aria-hidden="true">{fallbackLabel.trim().charAt(0).toUpperCase() || "F"}</span>
      )}
    </div>
  );
}
