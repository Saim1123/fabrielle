import Image from "next/image";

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
      <Image
        src={image?.url || "https://placehold.co/400"}
        alt={image?.altText || name}
        fill
        sizes="50px, 50px"
        unoptimized
      />
    </div>
  );
};
