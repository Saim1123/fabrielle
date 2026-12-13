import type { Prisma, PrismaClient } from "../app/generated/prisma/client";

type HomepagePrisma = Pick<PrismaClient, "product" | "category" | "collection">;

const homepageProductSelect = {
  id: true,
  name: true,
  slug: true,
  shortDescription: true,
  price: true,
  images: {
    orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    take: 1,
    select: { url: true, altText: true },
  },
} satisfies Prisma.ProductSelect;

const homepageCategorySelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  imageUrl: true,
} satisfies Prisma.CategorySelect;

const homepageCollectionSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  imageUrl: true,
} satisfies Prisma.CollectionSelect;

const featuredCollectionSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  imageUrl: true,
  products: {
    where: { status: "ACTIVE" },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: 1,
    select: {
      images: {
        orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
        take: 1,
        select: { url: true, altText: true },
      },
    },
  },
} satisfies Prisma.CollectionSelect;

type SelectedProduct = Prisma.ProductGetPayload<{ select: typeof homepageProductSelect }>;
type SelectedCategory = Prisma.CategoryGetPayload<{ select: typeof homepageCategorySelect }>;
type SelectedCollection = Prisma.CollectionGetPayload<{ select: typeof homepageCollectionSelect }>;
type SelectedFeaturedCollection = Prisma.CollectionGetPayload<{ select: typeof featuredCollectionSelect }>;

export type HomepageProduct = {
  id: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  price: string;
  image: { url: string; altText: string | null } | null;
};

export type HomepageOccasion = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  source: "category" | "collection";
};

export type HomepageFeaturedCollection = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  productImage: { url: string; altText: string | null } | null;
};

export type HomepageCatalog = {
  products: HomepageProduct[];
  occasions: HomepageOccasion[];
  featuredCollection: HomepageFeaturedCollection | null;
  unavailable: boolean;
};

function occasionKey(record: { name: string; slug: string }): "mehndi" | "nikah" | null {
  const values = [record.name, record.slug]
    .map((value) => value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " "))
    .join(" ");
  if (/(^|\s)mehndi(\s|$)/.test(values)) return "mehndi";
  if (/(^|\s)nikah(\s|$)/.test(values)) return "nikah";
  return null;
}

function mergeOccasions(
  collections: SelectedCollection[],
  categories: SelectedCategory[],
): HomepageOccasion[] {
  const byOccasion = new Map<string, HomepageOccasion>();
  for (const collection of collections) {
    const key = occasionKey(collection);
    if (key && !byOccasion.has(key)) {
      byOccasion.set(key, { ...collection, source: "collection" });
    }
  }
  for (const category of categories) {
    const key = occasionKey(category);
    if (key && !byOccasion.has(key)) {
      byOccasion.set(key, { ...category, source: "category" });
    }
  }
  return ["mehndi", "nikah"].flatMap((key) => {
    const occasion = byOccasion.get(key);
    return occasion ? [occasion] : [];
  });
}

function mapProduct(product: SelectedProduct): HomepageProduct {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    shortDescription: product.shortDescription,
    price: product.price.toString(),
    image: product.images[0] ?? null,
  };
}

function mapFeaturedCollection(collection: SelectedFeaturedCollection | null): HomepageFeaturedCollection | null {
  if (!collection) return null;
  return {
    id: collection.id,
    name: collection.name,
    slug: collection.slug,
    description: collection.description,
    imageUrl: collection.imageUrl,
    productImage: collection.products[0]?.images[0] ?? null,
  };
}

export async function getHomepageCatalog(prisma: HomepagePrisma): Promise<HomepageCatalog> {
  try {
    const [products, categories, collections, featuredCollection] = await Promise.all([
      prisma.product.findMany({
        where: { status: "ACTIVE" },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        take: 4,
        select: homepageProductSelect,
      }),
      prisma.category.findMany({
        where: { isActive: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: homepageCategorySelect,
      }),
      prisma.collection.findMany({
        where: { isActive: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: homepageCollectionSelect,
      }),
      prisma.collection.findFirst({
        where: {
          isActive: true,
          products: { some: { status: "ACTIVE" } },
        },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        select: featuredCollectionSelect,
      }),
    ]);

    return {
      products: products.map(mapProduct),
      occasions: mergeOccasions(collections, categories),
      featuredCollection: mapFeaturedCollection(featuredCollection),
      unavailable: false,
    };
  } catch {
    return { products: [], occasions: [], featuredCollection: null, unavailable: true };
  }
}

export function formatHomepagePrice(price: string): string {
  const amount = Number(price);
  if (!Number.isFinite(amount)) return price;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(amount);
}
