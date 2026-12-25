import type { Metadata } from "next";
import { Suspense } from "react";

import AdminProductsPage from "@/modules/admin/products"
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Products" };

function CatalogLoading() {
  return <div className="catalog-page" role="status" aria-label="Loading product catalog">
    <Skeleton className="h-12 w-64 max-w-full" />
    <Skeleton className="h-9 w-full" />
    <div className="catalog-panel catalog-skeleton">
      {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-[52px] w-full" />)}
    </div>
  </div>;
}

export default function Page() {
  return <Suspense fallback={<CatalogLoading />}><AdminProductsPage /></Suspense>;
}
