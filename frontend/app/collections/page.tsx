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

export const metadata: Metadata = buildPublicBrowseIndexMetadata("collection", process.env.NEXT_PUBLIC_SITE_URL);

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function CollectionsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<CatalogLoading title="Collections" />}>
      <CollectionsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CollectionsContent({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const query = parsePublicBrowseQuery(await searchParams);
  const result = await getPublicBrowseIndex("collection", query, prisma);
  return <CatalogIndexView kind="collection" result={result} />;
}
