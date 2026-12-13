import assert from "node:assert/strict";
import test from "node:test";

import { formatHomepagePrice, getHomepageCatalog } from "../lib/homepage-catalog.mts";

function makePrismaStub(options: {
  products?: Array<Record<string, unknown> & { status: string }>;
  categories?: Array<Record<string, unknown>>;
  collections?: Array<Record<string, unknown>>;
  featuredCollection?: Record<string, unknown> | null;
  fail?: boolean;
} = {}) {
  const { products = [], categories = [], collections = [], featuredCollection = null, fail = false } = options;
  const calls: { target: string; args: unknown }[] = [];
  const prisma = {
    product: {
      findMany: async (args: unknown) => {
        calls.push({ target: "product.findMany", args });
        if (fail) throw new Error("database unavailable");
        return products.filter((product) => product.status === "ACTIVE").slice(0, 4);
      },
    },
    category: {
      findMany: async (args: unknown) => {
        calls.push({ target: "category.findMany", args });
        if (fail) throw new Error("database unavailable");
        return categories;
      },
    },
    collection: {
      findMany: async (args: unknown) => {
        calls.push({ target: "collection.findMany", args });
        if (fail) throw new Error("database unavailable");
        return collections;
      },
      findFirst: async (args: unknown) => {
        calls.push({ target: "collection.findFirst", args });
        if (fail) throw new Error("database unavailable");
        return featuredCollection;
      },
    },
  };
  return { prisma: prisma as never, calls };
}

test("renders a genuine empty catalog without inventing products or collections", async () => {
  const { prisma, calls } = makePrismaStub();
  const catalog = await getHomepageCatalog(prisma);
  assert.deepEqual(catalog, { products: [], occasions: [], featuredCollection: null, unavailable: false });
  assert.equal(calls.length, 4);
});

test("queries ACTIVE products only and maps real product image and decimal price fields", async () => {
  const { prisma, calls } = makePrismaStub({
    products: [
      {
        id: "active-1", status: "ACTIVE", name: "Embroidered Lawn Suit", slug: "embroidered-lawn-suit",
        shortDescription: "A considered summer set.", price: { toString: () => "12500.00" },
        images: [{ url: "https://cdn.example/active.webp", altText: "Blue lawn suit" }],
      },
      {
        id: "draft-1", status: "DRAFT", name: "Unpublished Sample", slug: "unpublished-sample",
        shortDescription: null, price: { toString: () => "999.00" }, images: [],
      },
      {
        id: "archived-1", status: "ARCHIVED", name: "Past Collection Piece", slug: "past-collection-piece",
        shortDescription: null, price: { toString: () => "500.00" }, images: [],
      },
    ],
  });
  const catalog = await getHomepageCatalog(prisma);
  const query = calls.find((call) => call.target === "product.findMany")?.args as { where: { status: string }; take: number };

  assert.deepEqual(query.where, { status: "ACTIVE" });
  assert.equal(query.take, 4);
  assert.equal(catalog.products.length, 1);
  assert.equal(catalog.products[0]?.id, "active-1");
  assert.equal(catalog.products[0]?.price, "12500.00");
  assert.deepEqual(catalog.products[0]?.image, { url: "https://cdn.example/active.webp", altText: "Blue lawn suit" });
});

test("uses actual occasion collection/category records and the current collection relation", async () => {
  const { prisma, calls } = makePrismaStub({
    categories: [
      { id: "category-mehndi", name: "Mehndi Wear", slug: "mehndi-wear", description: "Green occasion wear.", imageUrl: null },
      { id: "category-nikah", name: "Nikah", slug: "nikah", description: null, imageUrl: "https://cdn.example/nikah.webp" },
    ],
    collections: [
      { id: "collection-mehndi", name: "Mehndi", slug: "mehndi", description: "A real edit.", imageUrl: "https://cdn.example/mehndi.webp" },
      { id: "collection-other", name: "Summer Edit", slug: "summer-edit", description: null, imageUrl: null },
    ],
    featuredCollection: {
      id: "collection-featured", name: "Summer Edit", slug: "summer-edit", description: "A real collection description.",
      imageUrl: null, products: [{ images: [{ url: "https://cdn.example/summer.webp", altText: "Summer edit" }] }],
    },
  });
  const catalog = await getHomepageCatalog(prisma);
  const occasionQuery = calls.find((call) => call.target === "category.findMany")?.args as { where: { isActive: boolean } };
  const featuredQuery = calls.find((call) => call.target === "collection.findFirst")?.args as {
    where: { isActive: boolean; products: { some: { status: string } } };
  };

  assert.deepEqual(occasionQuery.where, { isActive: true });
  assert.deepEqual(featuredQuery.where, { isActive: true, products: { some: { status: "ACTIVE" } } });
  assert.deepEqual(catalog.occasions.map(({ id, source }) => ({ id, source })), [
    { id: "collection-mehndi", source: "collection" },
    { id: "category-nikah", source: "category" },
  ]);
  assert.equal(catalog.featuredCollection?.slug, "summer-edit");
  assert.deepEqual(catalog.featuredCollection?.productImage, { url: "https://cdn.example/summer.webp", altText: "Summer edit" });
});

test("renders a safe unavailable state when the catalog database cannot be reached", async () => {
  const { prisma } = makePrismaStub({ fail: true });
  const catalog = await getHomepageCatalog(prisma);
  assert.deepEqual(catalog, { products: [], occasions: [], featuredCollection: null, unavailable: true });
});

test("formats catalog prices in the existing order currency default", () => {
  assert.equal(formatHomepagePrice("12500.00"), "$12,500.00");
  assert.equal(formatHomepagePrice("not-a-price"), "not-a-price");
});
