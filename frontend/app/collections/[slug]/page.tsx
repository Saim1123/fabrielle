import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CatalogDetailView, CatalogLoading } from "../../catalog-browse-ui";
import {
  buildPublicBrowseDetailMetadata,
  getPublicBrowseDetail,
  getPublicBrowseMetadataRecord,
  parsePublicBrowseQuery,
} from "@/lib/public-browse.mts";
import { prisma } from "@/lib/prisma";

type RouteProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Pick<RouteProps, "params">): Promise<Metadata> {
  const { slug } = await params;
  const record = await getPublicBrowseMetadataRecord("collection", slug, prisma);
  return buildPublicBrowseDetailMetadata("collection", slug, record, process.env.NEXT_PUBLIC_SITE_URL);
}

export default function PublicCollectionPage(props: RouteProps) {
  return (
    <Suspense fallback={<CatalogLoading title="Collection" />}>
      <PublicCollectionContent {...props} />
    </Suspense>
  );
}

async function PublicCollectionContent({ params, searchParams }: RouteProps) {
  await connection();
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const query = parsePublicBrowseQuery(search);
  const result = await getPublicBrowseDetail("collection", slug, query, prisma);
  if (result.kind === "not-found") notFound();
  return <CatalogDetailView kind="collection" result={result} query={query} />;
}
