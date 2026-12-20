import type { Metadata } from "next";

import AdminProductsPage from "@/modules/admin/products"

export const metadata: Metadata = { title: "Products" };

export default function Page() {
  return <AdminProductsPage />;
}
