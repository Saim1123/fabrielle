import type { Metadata } from "next";
import type { Prisma, PrismaClient } from "../app/generated/prisma/client";

export type PublicBrowseKind = "collection" | "category";
export type PublicProductSort = "newest" | "price-asc" | "price-desc";
export const PUBLIC_BROWSE_PAGE_SIZE = 12;

type PublicBrowsePrisma = Pick<PrismaClient, "product" | "category" | "collection">;

export type PublicBrowseQuery = {
  page: number;
  sort: PublicProductSort;
  limit: number;
};

export type PublicBrowseRecord = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  productCount: number;
};

export type PublicBrowseProduct = {
  id: string;
  name: string;
  slug: string;
  price: string;
  image: { url: string; altText: string | null } | null;
  secondaryImage: { url: string; altText: string | null } | null;
  variants: { id: string; sizeType: "STANDARD" | "CUSTOM"; sizeLabel: string; available: boolean }[];
};

export type PublicBrowsePagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

export type PublicBrowseIndexResult =
  | { kind: "loaded"; records: PublicBrowseRecord[]; pagination: PublicBrowsePagination }
  | { kind: "unavailable" };

export type PublicBrowseDetailResult =
  | {
      kind: "loaded";
      record: PublicBrowseRecord;
      products: PublicBrowseProduct[];
      pagination: PublicBrowsePagination;
    }
  | { kind: "not-found" }
  | { kind: "unavailable" };

const browseIndexSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  imageUrl: true,
  _count: { select: { products: { where: { status: "ACTIVE" } } } },
} satisfies Prisma.CollectionSelect;

const categoryIndexSelect = {
  ...browseIndexSelect,
} satisfies Prisma.CategorySelect;

const publicProductSelect = {
  id: true,
  name: true,
  slug: true,
  price: true,
  variants: {
    orderBy: [{ sizeType: "asc" }, { sizeLabel: "asc" }, { id: "asc" }],
    select: { id: true, sizeType: true, sizeLabel: true, stockOnHand: true, stockReserved: true, isAvailable: true },
  },
  images: {
    orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    take: 2,
    select: { url: true, altText: true },
  },
} satisfies Prisma.ProductSelect;

const browseDetailSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  imageUrl: true,
  _count: { select: { products: { where: { status: "ACTIVE" } } } },
} satisfies Prisma.CollectionSelect;

const categoryDetailSelect = {
  ...browseDetailSelect,
} satisfies Prisma.CategorySelect;

type SelectedBrowseRecord = Prisma.CollectionGetPayload<{ select: typeof browseIndexSelect }>;
type SelectedCategoryRecord = Prisma.CategoryGetPayload<{ select: typeof categoryIndexSelect }>;
type SelectedPublicProduct = Prisma.ProductGetPayload<{ select: typeof publicProductSelect }>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parsePublicBrowseQuery(
  searchParams: Record<string, string | string[] | undefined>,
): PublicBrowseQuery {
  const pageText = firstValue(searchParams.page);
  const page = pageText && /^[1-9]\d{0,5}$/.test(pageText) ? Number(pageText) : 1;
  const sortText = firstValue(searchParams.sort);
  const sort: PublicProductSort = sortText === "price-asc" || sortText === "price-desc" ? sortText : "newest";
  return { page, sort, limit: PUBLIC_BROWSE_PAGE_SIZE };
}

export function publicProductOrderBy(sort: PublicProductSort): Prisma.ProductOrderByWithRelationInput[] {
  if (sort === "price-asc") return [{ price: "asc" }, { id: "asc" }];
  if (sort === "price-desc") return [{ price: "desc" }, { id: "asc" }];
  return [{ createdAt: "desc" }, { id: "asc" }];
}

function mapBrowseRecord(record: SelectedBrowseRecord | SelectedCategoryRecord): PublicBrowseRecord {
  return {
    id: record.id,
    name: record.name,
    slug: record.slug,
    description: record.description,
    imageUrl: record.imageUrl,
    productCount: record._count.products,
  };
}

function mapPublicProduct(product: SelectedPublicProduct): PublicBrowseProduct {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: product.price.toString(),
    image: product.images[0] ?? null,
    secondaryImage: product.images[1] ?? null,
    variants: product.variants.map((variant) => ({
      id: variant.id,
      sizeType: variant.sizeType,
      sizeLabel: variant.sizeLabel,
      available: variant.isAvailable && variant.stockOnHand - variant.stockReserved > 0,
    })),
  };
}

function pagination(page: number, limit: number, total: number): PublicBrowsePagination {
  const totalPages = Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1 && total > 0,
  };
}

export async function getPublicBrowseIndex(
  kind: PublicBrowseKind,
  query: PublicBrowseQuery,
  prisma: PublicBrowsePrisma,
): Promise<PublicBrowseIndexResult> {
  const skip = (query.page - 1) * query.limit;
  if (!Number.isSafeInteger(skip)) return { kind: "loaded", records: [], pagination: pagination(1, query.limit, 0) };

  try {
    if (kind === "collection") {
      const where = { isActive: true } satisfies Prisma.CollectionWhereInput;
      const [records, total] = await Promise.all([
        prisma.collection.findMany({
          where,
          orderBy: [{ name: "asc" }, { id: "asc" }],
          skip,
          take: query.limit,
          select: browseIndexSelect,
        }),
        prisma.collection.count({ where }),
      ]);
      return { kind: "loaded", records: records.map(mapBrowseRecord), pagination: pagination(query.page, query.limit, total) };
    }

    const where = { isActive: true } satisfies Prisma.CategoryWhereInput;
    const [records, total] = await Promise.all([
      prisma.category.findMany({
        where,
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip,
        take: query.limit,
        select: categoryIndexSelect,
      }),
      prisma.category.count({ where }),
    ]);
    return { kind: "loaded", records: records.map(mapBrowseRecord), pagination: pagination(query.page, query.limit, total) };
  } catch {
    return { kind: "unavailable" };
  }
}

function getDetailProductsWhere(kind: PublicBrowseKind, id: string): Prisma.ProductWhereInput {
  return kind === "collection"
    ? { status: "ACTIVE", collections: { some: { id } } }
    : { status: "ACTIVE", categoryId: id };
}

async function loadDetailProducts(
  kind: PublicBrowseKind,
  id: string,
  query: PublicBrowseQuery,
  prisma: PublicBrowsePrisma,
): Promise<{ products: PublicBrowseProduct[]; total: number }> {
  const where = getDetailProductsWhere(kind, id);
  const skip = (query.page - 1) * query.limit;
  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: publicProductOrderBy(query.sort),
      skip,
      take: query.limit,
      select: publicProductSelect,
    }),
    prisma.product.count({ where }),
  ]);
  return { products: products.map(mapPublicProduct), total };
}

export async function getPublicBrowseDetail(
  kind: PublicBrowseKind,
  slug: string,
  query: PublicBrowseQuery,
  prisma: PublicBrowsePrisma,
): Promise<PublicBrowseDetailResult> {
  try {
    if (kind === "collection") {
      const record = await prisma.collection.findFirst({
        where: { slug, isActive: true },
        select: browseDetailSelect,
      });
      if (!record) return { kind: "not-found" };
      const pageData = await loadDetailProducts(kind, record.id, query, prisma);
      return {
        kind: "loaded",
        record: mapBrowseRecord(record),
        products: pageData.products,
        pagination: pagination(query.page, query.limit, pageData.total),
      };
    }

    const record = await prisma.category.findFirst({
      where: { slug, isActive: true },
      select: categoryDetailSelect,
    });
    if (!record) return { kind: "not-found" };
    const pageData = await loadDetailProducts(kind, record.id, query, prisma);
    return {
      kind: "loaded",
      record: mapBrowseRecord(record),
      products: pageData.products,
      pagination: pagination(query.page, query.limit, pageData.total),
    };
  } catch {
    return { kind: "unavailable" };
  }
}

export type PublicBrowseMetadataRecord = Pick<PublicBrowseRecord, "name" | "slug" | "description">;

export async function getPublicBrowseMetadataRecord(
  kind: PublicBrowseKind,
  slug: string,
  prisma: PublicBrowsePrisma,
): Promise<PublicBrowseMetadataRecord | null> {
  try {
    const select = { name: true, slug: true, description: true } as const;
    const record = kind === "collection"
      ? await prisma.collection.findFirst({ where: { slug, isActive: true }, select })
      : await prisma.category.findFirst({ where: { slug, isActive: true }, select });
    return record;
  } catch {
    return null;
  }
}

function canonicalUrl(path: string, siteUrl: string | undefined): string | undefined {
  if (!siteUrl) return undefined;
  try {
    return new URL(path, siteUrl).toString();
  } catch {
    return undefined;
  }
}

export function buildPublicBrowseIndexMetadata(
  kind: PublicBrowseKind,
  siteUrl?: string,
): Metadata {
  const pathname = kind === "collection" ? "/collections" : "/categories";
  const noun = kind === "collection" ? "collections" : "categories";
  const canonical = canonicalUrl(pathname, siteUrl);
  return {
    title: kind === "collection" ? "Collections" : "Categories",
    description: `Explore Fabrielle ${noun} and find an edit for the moments that matter.`,
    ...(canonical ? { alternates: { canonical } } : {}),
  };
}

export function buildPublicBrowseDetailMetadata(
  kind: PublicBrowseKind,
  slug: string,
  record: PublicBrowseMetadataRecord | null,
  siteUrl?: string,
): Metadata {
  const noun = kind === "collection" ? "Collection" : "Category";
  if (!record) {
    return {
      title: noun,
      description: `Explore Fabrielle ${noun.toLowerCase()} pieces.`,
    };
  }
  const path = `/${kind === "collection" ? "collections" : "categories"}/${encodeURIComponent(slug)}`;
  const canonical = canonicalUrl(path, siteUrl);
  return {
    title: record.name,
    description: record.description?.trim() || `Explore ${record.name}, a Fabrielle ${noun.toLowerCase()}.`,
    ...(canonical ? { alternates: { canonical } } : {}),
  };
}

export function buildPublicBrowsePageHref(
  basePath: string,
  page: number,
  sort: PublicProductSort,
): string {
  const params = new URLSearchParams();
  if (page > 1) params.set("page", String(page));
  if (sort !== "newest") params.set("sort", sort);
  const queryString = params.toString();
  return queryString ? `${basePath}?${queryString}` : basePath;
}
