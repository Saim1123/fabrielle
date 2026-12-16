import assert from "node:assert/strict";
import test from "node:test";

import { formatUsd } from "../lib/currency.mts";
import {
  buildPublicProductMetadata,
  getPublicProductDetail,
  getPublicProductMetadataRecord,
  getPublicProductPrice,
} from "../lib/public-product.mts";

function decimal(value: string) {
  return { toString: () => value };
}

function makeProduct(overrides: Record<string, unknown> = {}) {
  return {
    id: "product-1",
    slug: "embroidered-lawn-suit",
    name: "Embroidered Lawn Suit",
    status: "ACTIVE",
    description: "A detailed hand-finished ensemble.",
    shortDescription: "A considered summer set.",
    price: decimal("12500.00"),
    compareAtPrice: decimal("15000.00"),
    seoTitle: "The Embroidered Lawn Suit",
    seoDescription: "Discover a detailed hand-finished lawn ensemble from Fabrielle.",
    category: { name: "Ready to Wear", slug: "ready-to-wear" },
    collections: [{ name: "Summer Edit", slug: "summer-edit" }],
    images: [
      {
        id: "image-secondary",
        url: "https://cdn.example/secondary.webp",
        altText: "Back detail",
        sortOrder: 1,
        isPrimary: false,
        createdAt: new Date("2026-01-02T00:00:00Z"),
      },
      {
        id: "image-primary",
        url: "https://cdn.example/primary.webp",
        altText: "Front view in ivory",
        sortOrder: 8,
        isPrimary: true,
        createdAt: new Date("2026-01-03T00:00:00Z"),
      },
      {
        id: "image-detail-early",
        url: "https://cdn.example/detail-early.webp",
        altText: null,
        sortOrder: 0,
        isPrimary: false,
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
    variants: [
      {
        id: "standard-small",
        sizeType: "STANDARD",
        sizeLabel: "Small",
        priceOverride: decimal("13000.00"),
        stockOnHand: 5,
        stockReserved: 2,
        isAvailable: true,
      },
      {
        id: "custom-order",
        sizeType: "CUSTOM",
        sizeLabel: "Made to measure",
        priceOverride: null,
        stockOnHand: 0,
        stockReserved: 0,
        isAvailable: true,
      },
      {
        id: "standard-medium",
        sizeType: "STANDARD",
        sizeLabel: "Medium",
        priceOverride: null,
        stockOnHand: 4,
        stockReserved: 4,
        isAvailable: true,
      },
      {
        id: "standard-large",
        sizeType: "STANDARD",
        sizeLabel: "Large",
        priceOverride: null,
        stockOnHand: 7,
        stockReserved: 1,
        isAvailable: false,
      },
    ],
    ...overrides,
  };
}

function makePrisma(products: Array<Record<string, unknown>>, fail = false) {
  const calls: Array<{ args: Record<string, unknown> }> = [];
  const prisma = {
    product: {
      findFirst: async (args: Record<string, unknown>) => {
        calls.push({ args });
        if (fail) throw new Error("database failure details must not escape");
        const where = args.where as { slug: string; status: string };
        return products.find((product) => product.slug === where.slug && product.status === where.status) ?? null;
      },
    },
  };
  return { prisma: prisma as never, calls };
}

test("loads a public product by slug and queries only ACTIVE products", async () => {
  const active = makeProduct();
  const { prisma, calls } = makePrisma([
    makeProduct({ id: "draft-1", slug: "draft-piece", status: "DRAFT" }),
    makeProduct({ id: "archived-1", slug: "archived-piece", status: "ARCHIVED" }),
    active,
  ]);
  const result = await getPublicProductDetail("embroidered-lawn-suit", prisma);

  assert.equal(result.kind, "loaded");
  assert.deepEqual(calls[0]?.args.where, { slug: "embroidered-lawn-suit", status: "ACTIVE" });
  if (result.kind === "loaded") {
    assert.equal(result.product.id, "product-1");
    assert.equal(result.product.name, "Embroidered Lawn Suit");
    assert.equal(result.product.price, "12500.00");
    assert.equal(result.product.compareAtPrice, "15000.00");
    assert.deepEqual(result.product.category, { name: "Ready to Wear", slug: "ready-to-wear" });
    assert.deepEqual(result.product.collections, [{ name: "Summer Edit", slug: "summer-edit" }]);
  }
});

test("draft, archived, and missing products resolve as not found", async () => {
  const { prisma } = makePrisma([
    makeProduct({ slug: "draft-piece", status: "DRAFT" }),
    makeProduct({ slug: "archived-piece", status: "ARCHIVED" }),
  ]);

  assert.deepEqual(await getPublicProductDetail("draft-piece", prisma), { kind: "not-found" });
  assert.deepEqual(await getPublicProductDetail("archived-piece", prisma), { kind: "not-found" });
  assert.deepEqual(await getPublicProductDetail("missing-piece", prisma), { kind: "not-found" });
});

test("variant availability combines sellability with unreserved stock and preserves price overrides", async () => {
  const { prisma } = makePrisma([makeProduct()]);
  const result = await getPublicProductDetail("embroidered-lawn-suit", prisma);

  assert.equal(result.kind, "loaded");
  if (result.kind !== "loaded") return;
  assert.deepEqual(result.product.variants, [
    { id: "standard-large", sizeType: "STANDARD", sizeLabel: "Large", priceOverride: null, available: false },
    { id: "standard-medium", sizeType: "STANDARD", sizeLabel: "Medium", priceOverride: null, available: false },
    { id: "standard-small", sizeType: "STANDARD", sizeLabel: "Small", priceOverride: "13000.00", available: true },
    { id: "custom-order", sizeType: "CUSTOM", sizeLabel: "Made to measure", priceOverride: null, available: false },
  ]);
  assert.equal(getPublicProductPrice(result.product, null), "12500.00");
  assert.equal(getPublicProductPrice(result.product, "standard-small"), "13000.00");
  assert.equal(getPublicProductPrice(result.product, "standard-medium"), "12500.00");
  assert.equal(formatUsd(getPublicProductPrice(result.product, null)), "$12,500.00");
  assert.equal(formatUsd(getPublicProductPrice(result.product, "standard-small")), "$13,000.00");
});

test("images place the primary image first, then respect display order", async () => {
  const { prisma, calls } = makePrisma([makeProduct()]);
  const result = await getPublicProductDetail("embroidered-lawn-suit", prisma);
  const select = calls[0]?.args.select as { images: { orderBy: unknown } };

  assert.deepEqual(select.images.orderBy, [
    { isPrimary: "desc" },
    { sortOrder: "asc" },
    { createdAt: "asc" },
    { id: "asc" },
  ]);
  assert.equal(result.kind, "loaded");
  if (result.kind === "loaded") {
    assert.deepEqual(result.product.images.map((image) => image.id), [
      "image-primary",
      "image-detail-early",
      "image-secondary",
    ]);
    assert.equal(result.product.images[0]?.isPrimary, true);
  }
});

test("metadata uses active product SEO values and canonical slug URL", async () => {
  const { prisma, calls } = makePrisma([makeProduct()]);
  const record = await getPublicProductMetadataRecord("embroidered-lawn-suit", prisma);
  const metadata = buildPublicProductMetadata("embroidered-lawn-suit", record, "https://shop.example");

  assert.deepEqual(calls[0]?.args.where, { slug: "embroidered-lawn-suit", status: "ACTIVE" });
  assert.equal(metadata.title, "The Embroidered Lawn Suit");
  assert.equal(metadata.description, "Discover a detailed hand-finished lawn ensemble from Fabrielle.");
  assert.deepEqual(metadata.alternates, { canonical: "https://shop.example/products/embroidered-lawn-suit" });
});

test("metadata falls back to product copy when optional SEO fields are absent", async () => {
  const { prisma } = makePrisma([makeProduct({ seoTitle: null, seoDescription: null, shortDescription: "An ivory ensemble." })]);
  const record = await getPublicProductMetadataRecord("embroidered-lawn-suit", prisma);
  const metadata = buildPublicProductMetadata("embroidered-lawn-suit", record);

  assert.equal(metadata.title, "Embroidered Lawn Suit");
  assert.equal(metadata.description, "An ivory ensemble.");
  assert.equal(metadata.alternates, undefined);
});

test("database failures become a neutral unavailable result", async () => {
  const { prisma } = makePrisma([], true);
  assert.deepEqual(await getPublicProductDetail("embroidered-lawn-suit", prisma), { kind: "unavailable" });
  assert.equal(await getPublicProductMetadataRecord("embroidered-lawn-suit", prisma), null);
});
