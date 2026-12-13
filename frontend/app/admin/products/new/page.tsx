import type { Metadata } from "next";

import ProductCreateForm from "./product-create-form";

export const metadata: Metadata = { title: "New product" };

export default function NewProductPage() {
  return <ProductCreateForm />;
}
