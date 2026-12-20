import * as React from "react";
import Image from "next/image";

import { AdminProductListResponse } from "@/lib/admin-product-listing.mts";

interface Props {
  name: string;
  image: AdminProductListResponse["products"][number]["primaryImage"];
}

export const ProductImage = ({ name, image }: Props) => {
  const [failed, setFailed] = React.useState(false);

  return (
    <div
      className="admin-product-image"
      role="img"
      aria-label={
        image && !failed ? image.altText || name : `${name} image placeholder`
      }
    >
      {image && !failed ? (
        <Image
          src={image.url}
          alt={image.altText || name}
          fill
          sizes="(max-width: 760px) 72px, 64px"
          unoptimized
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden="true">
          {name.trim().charAt(0).toUpperCase() || "F"}
        </span>
      )}
    </div>
  );
};
