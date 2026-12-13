import type { Metadata } from "next";
import type { Prisma, PrismaClient } from "../app/generated/prisma/client";

type PublicProductPrisma = Pick<PrismaClient, "product">;

const publicProductSelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  shortDescription: true,
  price: true,
  compareAtPrice: true,
  seoTitle: true,
  seoDescription: true,
  category: { select: { name: true, slug: true } },
  collections: {
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { name: true, slug: true },
  },
  images: {
    orderBy: [
      { isPrimary: "desc" },
      { sortOrder: "asc" },
      { createdAt: "asc" },
      { id: "asc" },
    ],
    select: { id: true, url: true, altText: true, sortOrder: true, isPrimary: true, createdAt: true },
  },
  variants: {
    orderBy: [{ sizeType: "asc" }, { sizeLabel: "asc" }, { id: "asc" }],
    select: {
      id: true,
      sizeType: true,
      sizeLabel: true,
      priceOverride: true,
      stockOnHand: true,
      stockReserved: true,
      isAvailable: true,
    },
  },
} satisfies Prisma.ProductSelect;

const publicProductMetadataSelect = {
  slug: true,
  name: true,
  description: true,
  shortDescription: true,
  seoTitle: true,
  seoDescription: true,
} satisfies Prisma.ProductSelect;

type SelectedPublicProduct = Prisma.ProductGetPayload<{ select: typeof publicProductSelect }>;
export type PublicProductMetadataRecord = Prisma.ProductGetPayload<{ select: typeof publicProductMetadataSelect }>;

export type PublicProduct = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  shortDescription: string | null;
  price: string;
  compareAtPrice: string | null;
  category: { name: string; slug: string } | null;
  collections: Array<{ name: string; slug: string }>;
  images: Array<{
    id: string;
    url: string;
    altText: string | null;
    sortOrder: number;
    isPrimary: boolean;
  }>;
  variants: Array<{
    id: string;
    sizeType: "STANDARD" | "CUSTOM";
    sizeLabel: string;
    priceOverride: string | null;
    available: boolean;
  }>;
};

export type PublicProductResult =
  | { kind: "loaded"; product: PublicProduct }
  | { kind: "not-found" }
  | { kind: "unavailable" };

function mapPublicProduct(product: SelectedPublicProduct): PublicProduct {
  const images = [...product.images]
    .sort((left, right) => {
      const primaryOrder = Number(right.isPrimary) - Number(left.isPrimary);
      if (primaryOrder) return primaryOrder;
      const displayOrder = left.sortOrder - right.sortOrder;
      if (displayOrder) return displayOrder;
      const createdOrder = left.createdAt.getTime() - right.createdAt.getTime();
      return createdOrder || left.id.localeCompare(right.id);
    })
    .map(({ id, url, altText, sortOrder, isPrimary }) => ({ id, url, altText, sortOrder, isPrimary }));

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    shortDescription: product.shortDescription,
    price: product.price.toString(),
    compareAtPrice: product.compareAtPrice?.toString() ?? null,
    category: product.category,
    collections: product.collections,
    images,
    variants: [...product.variants]
      .sort((left, right) => {
        if (left.sizeType !== right.sizeType) return left.sizeType === "STANDARD" ? -1 : 1;
        return left.sizeLabel.localeCompare(right.sizeLabel) || left.id.localeCompare(right.id);
      })
      .map((variant) => ({
        id: variant.id,
        sizeType: variant.sizeType,
        sizeLabel: variant.sizeLabel,
        priceOverride: variant.priceOverride?.toString() ?? null,
        available: variant.isAvailable && variant.stockOnHand - variant.stockReserved > 0,
      })),
  };
}

export function getPublicProductPrice(product: PublicProduct, variantId: string | null): string {
  const variant = product.variants.find((item) => item.id === variantId);
  return variant?.priceOverride ?? product.price;
}

export async function getPublicProductDetail(
  slug: string,
  prisma: PublicProductPrisma,
): Promise<PublicProductResult> {
  try {
    const product = await prisma.product.findFirst({
      where: { slug, status: "ACTIVE" },
      select: publicProductSelect,
    });
    return product ? { kind: "loaded", product: mapPublicProduct(product) } : { kind: "not-found" };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function getPublicProductMetadataRecord(
  slug: string,
  prisma: PublicProductPrisma,
): Promise<PublicProductMetadataRecord | null> {
  try {
    return await prisma.product.findFirst({
      where: { slug, status: "ACTIVE" },
      select: publicProductMetadataSelect,
    });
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

function descriptionForMetadata(record: PublicProductMetadataRecord): string {
  const description = record.seoDescription?.trim()
    || record.shortDescription?.trim()
    || record.description?.trim()
    || `Discover ${record.name}, a Fabrielle ready-to-wear piece.`;
  return description.length > 160 ? `${description.slice(0, 157).trimEnd()}…` : description;
}

export function buildPublicProductMetadata(
  slug: string,
  record: PublicProductMetadataRecord | null,
  siteUrl?: string,
): Metadata {
  if (!record) {
    return {
      title: "Product",
      description: "Explore Fabrielle's Pakistani ready-to-wear collection.",
    };
  }

  const canonical = canonicalUrl(`/products/${encodeURIComponent(slug)}`, siteUrl);
  return {
    title: record.seoTitle?.trim() || record.name,
    description: descriptionForMetadata(record),
    ...(canonical ? { alternates: { canonical } } : {}),
  };
}
