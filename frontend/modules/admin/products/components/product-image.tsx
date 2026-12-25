import Image from "next/image";
import { PackageIcon } from "lucide-react";

import { AdminProductListResponse } from "@/lib/admin-product-listing.mts";

interface Props {
  name: string;
  image: AdminProductListResponse["products"][number]["primaryImage"];
}

export const ProductImage = ({ name, image }: Props) => {
  return (
    <div
      className="admin-product-image"
      role="img"
      aria-label={image?.altText || name}
    >
      {image?.url ? <Image
        src={image.url}
        alt={image.altText || name}
        fill
        sizes="64px"
        unoptimized
      /> : <PackageIcon size={20} aria-hidden="true" />}
    </div>
  );
};
