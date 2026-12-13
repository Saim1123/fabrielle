import type { Metadata } from "next";
import { Suspense } from "react";

import ProductVariantManager from "./product-variant-manager";

export const metadata: Metadata = { title: "Product variants and imagery" };

async function ProductEditorContent({
  searchParams,
}: {
  searchParams: Promise<{ productId?: string | string[] }>;
}) {
  const { productId } = await searchParams;
  return <ProductVariantManager productId={typeof productId === "string" ? productId : null} />;
}

export default function ProductEditorPage({
  searchParams,
}: PageProps<"/admin/products/editor">) {
  return (
    <Suspense fallback={<div className="admin-auth-loading" role="status">Loading product…</div>}>
      <ProductEditorContent searchParams={searchParams} />
    </Suspense>
  );
}
