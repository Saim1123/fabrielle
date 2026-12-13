import type { Metadata } from "next";

import ProductListing from "./product-listing";

export const metadata: Metadata = { title: "Products" };

export default function AdminProductsPage() {
  return <ProductListing />;
}
