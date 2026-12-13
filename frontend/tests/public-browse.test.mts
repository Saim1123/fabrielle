import assert from "node:assert/strict";
import test from "node:test";

import {
  buildPublicBrowseDetailMetadata,
  buildPublicBrowseIndexMetadata,
  getPublicBrowseDetail,
  getPublicBrowseIndex,
  getPublicBrowseMetadataRecord,
  parsePublicBrowseQuery,
  publicProductOrderBy,
  type PublicBrowseKind,
} from "../lib/public-browse.mts";

type StubRecord = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  isActive?: boolean;
  _count?: { products: number };
};

function makePrismaStub(options: {
  categories?: StubRecord[];
  collections?: StubRecord[];
  products?: Array<Record<string, unknown> & { status: string; createdAt?: string; priceValue?: number }>;
  fail?: boolean;
} = {}) {
  const categories = options.categories ?? [];
  const collections = options.collections ?? [];
  const products = options.products ?? [];
  const fail = options.fail ?? false;
  const calls: Array<{ model: string; operation: string; args: Record<string, unknown> }> = [];

  function delegate(model: "category" | "collection", source: StubRecord[]) {
    return {
      findMany: async (args: Record<string, unknown>) => {
        calls.push({ model, operation: "findMany", args });
        if (fail) throw new Error("database unavailable");
        return source.filter((record) => record.isActive !== false && (args.where as { isActive?: boolean })?.isActive === true);
      },
      count: async (args: Record<string, unknown>) => {
        calls.push({ model, operation: "count", args });
        if (fail) throw new Error("database unavailable");
        return source.filter((record) => record.isActive !== false && (args.where as { isActive?: boolean })?.isActive === true).length;
      },
      findFirst: async (args: Record<string, unknown>) => {
        calls.push({ model, operation: "findFirst", args });
        if (fail) throw new Error("database unavailable");
        const where = args.where as { slug?: string; isActive?: boolean };
        const record = source.find((entry) => entry.slug === where.slug && entry.isActive !== false && where.isActive === true);
        return record ?? null;
      },
    };
  }

  const prisma = {
    category: delegate("category", categories),
    collection: delegate("collection", collections),
    product: {
      findMany: async (args: Record<string, unknown>) => {
        calls.push({ model: "product", operation: "findMany", args });
        if (fail) throw new Error("database unavailable");
        const where = args.where as { status?: string; categoryId?: string; collections?: { some: { id: string } } };
        const skip = Number(args.skip ?? 0);
        const take = Number(args.take ?? 12);
        return products
          .filter((product) => product.status === where.status && where.status === "ACTIVE")
          .slice(skip, skip + take)
          .map((product) => ({
            id: product.id,
            name: product.name,
            slug: product.slug,
            price: { toString: () => String(product.price ?? "100.00") },
            images: product.images ?? [],
          }));
      },
      count: async (args: Record<string, unknown>) => {
        calls.push({ model: "product", operation: "count", args });
        if (fail) throw new Error("database unavailable");
        const where = args.where as { status?: string };
        return products.filter((product) => product.status === where.status && where.status === "ACTIVE").length;
      },
    },
  };

  return { prisma: prisma as never, calls };
}

const activeCollection: StubRecord = {
  id: "collection-1",
  name: "Mehndi Edit",
  slug: "mehndi-edit",
  description: "A real occasion edit.",
  imageUrl: "https://cdn.example/mehndi.webp",
  isActive: true,
  _count: { products: 14 },
};

const activeCategory: StubRecord = {
  id: "category-1",
  name: "Ready to Wear",
  slug: "ready-to-wear",
  description: null,
  imageUrl: null,
  isActive: true,
  _count: { products: 2 },
};

test("public indexes return active collections and categories only with active product counts", async () => {
  const { prisma, calls } = makePrismaStub({
    collections: [activeCollection, { ...activeCollection, id: "inactive", slug: "hidden", isActive: false }],
    categories: [activeCategory],
  });
  const query = parsePublicBrowseQuery({ page: "2" });
  const collectionResult = await getPublicBrowseIndex("collection", query, prisma);
  const categoryResult = await getPublicBrowseIndex("category", parsePublicBrowseQuery({}), prisma);
  const collectionQuery = calls.find((call) => call.model === "collection" && call.operation === "findMany")?.args;

  assert.equal(collectionResult.kind, "loaded");
  assert.equal(categoryResult.kind, "loaded");
  if (collectionResult.kind === "loaded") {
    assert.deepEqual(collectionResult.records.map(({ slug }) => slug), ["mehndi-edit"]);
    assert.equal(collectionResult.records[0]?.productCount, 14);
    assert.equal(collectionResult.pagination.page, 2);
  }
  assert.equal(collectionQuery?.skip, 12);
  assert.equal(collectionQuery?.take, 12);
  assert.ok(calls.every((call) => (call.args.where as { isActive?: boolean }).isActive === true));
});

test("inactive and unknown category or collection slugs are not publicly accessible", async () => {
  const { prisma, calls } = makePrismaStub({
    collections: [{ ...activeCollection, isActive: false }],
    categories: [{ ...activeCategory, isActive: false }],
  });

  for (const kind of ["collection", "category"] as PublicBrowseKind[]) {
    const result = await getPublicBrowseDetail(kind, "hidden", parsePublicBrowseQuery({}), prisma);
    assert.deepEqual(result, { kind: "not-found" });
  }
  assert.ok(calls.every((call) => (call.args.where as { isActive?: boolean }).isActive === true));
});

test("detail results exclude draft and archived products and support price sorting with pagination", async () => {
  const activeProducts = Array.from({ length: 14 }, (_, index) => ({
    id: `product-${index}`,
    name: `Piece ${index}`,
    slug: `piece-${index}`,
    status: "ACTIVE",
    price: `${index + 1}.00`,
    images: [{ url: `https://cdn.example/${index}.webp`, altText: null }],
  }));
  const { prisma, calls } = makePrismaStub({
    collections: [activeCollection],
    products: [...activeProducts, { id: "draft", name: "Draft", slug: "draft", status: "DRAFT" }, { id: "old", name: "Old", slug: "old", status: "ARCHIVED" }],
  });
  const query = parsePublicBrowseQuery({ page: "2", sort: "price-asc" });
  const result = await getPublicBrowseDetail("collection", activeCollection.slug, query, prisma);
  const productQuery = calls.find((call) => call.model === "product" && call.operation === "findMany")?.args;

  assert.equal(result.kind, "loaded");
  if (result.kind === "loaded") {
    assert.equal(result.products.length, 2);
    assert.equal(result.products[0]?.slug, "piece-12");
    assert.equal(result.pagination.total, 14);
    assert.equal(result.pagination.totalPages, 2);
    assert.equal(result.pagination.hasPreviousPage, true);
    assert.equal(result.pagination.hasNextPage, false);
  }
  assert.deepEqual(productQuery?.where, { status: "ACTIVE", collections: { some: { id: "collection-1" } } });
  assert.deepEqual(productQuery?.orderBy, [{ price: "asc" }, { id: "asc" }]);
  assert.equal(productQuery?.skip, 12);
  assert.equal(productQuery?.take, 12);
});

test("category detail queries product categoryId and sorts newest or price high to low", async () => {
  const { prisma, calls } = makePrismaStub({ categories: [activeCategory], products: [] });
  await getPublicBrowseDetail("category", activeCategory.slug, parsePublicBrowseQuery({ sort: "price-desc" }), prisma);
  const productQuery = calls.find((call) => call.model === "product" && call.operation === "findMany")?.args;

  assert.deepEqual(productQuery?.where, { status: "ACTIVE", categoryId: "category-1" });
  assert.deepEqual(productQuery?.orderBy, [{ price: "desc" }, { id: "asc" }]);
  assert.deepEqual(publicProductOrderBy("newest"), [{ createdAt: "desc" }, { id: "asc" }]);
});

test("empty collections keep a valid empty product result and missing slugs stay not found", async () => {
  const { prisma } = makePrismaStub({ collections: [{ ...activeCollection, _count: { products: 0 } }] });
  const empty = await getPublicBrowseDetail("collection", activeCollection.slug, parsePublicBrowseQuery({}), prisma);
  const missing = await getPublicBrowseDetail("collection", "missing-edit", parsePublicBrowseQuery({}), prisma);

  assert.equal(empty.kind, "loaded");
  if (empty.kind === "loaded") {
    assert.deepEqual(empty.products, []);
    assert.equal(empty.pagination.total, 0);
    assert.equal(empty.pagination.totalPages, 0);
  }
  assert.deepEqual(missing, { kind: "not-found" });
});

test("metadata uses active record names, descriptions, and canonical slug paths", async () => {
  const { prisma, calls } = makePrismaStub({ collections: [activeCollection], categories: [activeCategory] });
  const record = await getPublicBrowseMetadataRecord("collection", activeCollection.slug, prisma);
  const detail = buildPublicBrowseDetailMetadata("collection", activeCollection.slug, record, "https://shop.example");
  const fallback = buildPublicBrowseDetailMetadata("category", "ready-to-wear", null);
  const index = buildPublicBrowseIndexMetadata("category", "https://shop.example");

  assert.deepEqual(calls[0]?.args.where, { slug: "mehndi-edit", isActive: true });
  assert.equal(detail.title, "Mehndi Edit");
  assert.equal(detail.description, "A real occasion edit.");
  assert.deepEqual(detail.alternates, { canonical: "https://shop.example/collections/mehndi-edit" });
  assert.equal(fallback.title, "Category");
  assert.deepEqual(index.alternates, { canonical: "https://shop.example/categories" });
  assert.equal(buildPublicBrowseIndexMetadata("collection").alternates, undefined);
});

test("invalid query values safely fall back and pagination links preserve supported sorting", async () => {
  const query = parsePublicBrowseQuery({ page: "0", sort: "random" });
  assert.deepEqual(query, { page: 1, sort: "newest", limit: 12 });
  const valid = parsePublicBrowseQuery({ page: "3", sort: "price-desc" });
  assert.deepEqual(valid, { page: 3, sort: "price-desc", limit: 12 });
});

test("database failures produce safe unavailable results rather than exposing query errors", async () => {
  const { prisma } = makePrismaStub({ fail: true });
  assert.deepEqual(await getPublicBrowseIndex("collection", parsePublicBrowseQuery({}), prisma), { kind: "unavailable" });
  assert.deepEqual(await getPublicBrowseDetail("category", "ready-to-wear", parsePublicBrowseQuery({}), prisma), { kind: "unavailable" });
  assert.equal(await getPublicBrowseMetadataRecord("category", "ready-to-wear", prisma), null);
});
