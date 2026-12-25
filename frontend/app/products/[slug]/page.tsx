import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import ProductDetailExperience from "./product-detail-experience";
import { StorefrontAnnouncement, StorefrontFooter, StorefrontHeader } from "@/app/storefront-chrome";
import {
  buildPublicProductMetadata,
  getPublicProductDetail,
  getPublicProductMetadataRecord,
} from "@/lib/public-product.mts";
import { getPublicBrowseDetail, type PublicBrowseProduct } from "@/lib/public-browse.mts";
import { prisma } from "@/lib/prisma";

type RouteProps = { params: Promise<{ slug: string }> };

function StorefrontShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="storefront-shell">
      <StorefrontAnnouncement />
      <StorefrontHeader />
      {children}
      <StorefrontFooter />
    </div>
  );
}

function ProductLoading() {
  return (
    <StorefrontShell>
      <main className="storefront-product-detail-page" aria-busy="true">
        <div className="storefront-product-loading" role="status">Preparing this piece…</div>
      </main>
    </StorefrontShell>
  );
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { slug } = await params;
  const record = await getPublicProductMetadataRecord(slug, prisma);
  return buildPublicProductMetadata(slug, record, process.env.NEXT_PUBLIC_SITE_URL);
}

export default function PublicProductPage(props: RouteProps) {
  return (
    <Suspense fallback={<ProductLoading />}>
      <PublicProductContent {...props} />
    </Suspense>
  );
}

async function PublicProductContent({ params }: RouteProps) {
  await connection();
  const { slug } = await params;
  const result = await getPublicProductDetail(slug, prisma);

  if (result.kind === "not-found") notFound();
  if (result.kind === "unavailable") {
    return (
      <StorefrontShell>
        <main className="storefront-product-detail-page">
          <div className="storefront-product-unavailable" role="status">
            <p className="storefront-eyebrow">Fabrielle · The collection</p>
            <h1>This piece is temporarily unavailable.</h1>
            <p>Please return shortly, or continue exploring the collection.</p>
          </div>
        </main>
      </StorefrontShell>
    );
  }

  const relatedSource = result.product.collections[0]
    ? { kind: "collection" as const, slug: result.product.collections[0].slug }
    : result.product.category
      ? { kind: "category" as const, slug: result.product.category.slug }
      : null;
  let relatedProducts: PublicBrowseProduct[] = [];
  if (relatedSource) {
    const related = await getPublicBrowseDetail(relatedSource.kind, relatedSource.slug, { page: 1, sort: "newest", limit: 8 }, prisma);
    if (related.kind === "loaded") relatedProducts = related.products.filter((item) => item.id !== result.product.id).slice(0, 4);
  }

  return (
    <StorefrontShell>
      <ProductDetailExperience product={result.product} relatedProducts={relatedProducts} />
    </StorefrontShell>
  );
}
