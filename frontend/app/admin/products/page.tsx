import type { Metadata } from "next";

import AdminProductsPage from "@/app/modules/admin/products";

export const metadata: Metadata = { title: "Products" };

export default function Page() {
  return <AdminProductsPage />;
}
