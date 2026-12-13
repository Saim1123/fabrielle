import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { CatalogIndexView, CatalogLoading } from "../catalog-browse-ui";
import {
  buildPublicBrowseIndexMetadata,
  getPublicBrowseIndex,
  parsePublicBrowseQuery,
} from "@/lib/public-browse.mts";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = buildPublicBrowseIndexMetadata("category", process.env.NEXT_PUBLIC_SITE_URL);

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function CategoriesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<CatalogLoading title="Categories" />}>
      <CategoriesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CategoriesContent({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const query = parsePublicBrowseQuery(await searchParams);
  const result = await getPublicBrowseIndex("category", query, prisma);
  return <CatalogIndexView kind="category" result={result} />;
}
