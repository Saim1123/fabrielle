import assert from "node:assert/strict";
import test from "node:test";

import type { PrismaClient } from "../app/generated/prisma/client";
import { createAdminProductDetailGetHandler } from "../lib/admin-product-detail-handler.mts";

type ProductDetail = Record<string, unknown>;

type TestOptions = {
  authorization?:
    | { ok: true; user: { id: string; role: "ADMIN" | "SUPER_ADMIN"; isActive: true } }
    | { ok: false; response: Response };
  product?: ProductDetail | null;
  databaseError?: unknown;
};

const productDetail: ProductDetail = {
  id: "product-1",
  name: "Embroidered Lawn Suit",
  slug: "embroidered-lawn-suit",
  description: "A detailed description.",
  shortDescription: "A light embroidered lawn suit.",
  price: 125.5,
  compareAtPrice: 150,
  status: "ACTIVE",
  isFeatured: true,
  seoTitle: "Embroidered Lawn Suit",
  seoDescription: "Shop the embroidered lawn suit.",
  categoryId: "category-1",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  category: {
    id: "category-1",
    name: "Ready to Wear",
    slug: "ready-to-wear",
    description: null,
    imageUrl: null,
    isActive: true,
  },
  collections: [
    {
      id: "collection-1",
      name: "Eid Edit",
      slug: "eid-edit",
      description: null,
      imageUrl: null,
      isActive: true,
    },
  ],
  variants: [
    {
      id: "variant-1",
      sku: "FAB-EMB-M",
      sizeType: "STANDARD",
      sizeLabel: "M",
      priceOverride: null,
      stockOnHand: 8,
      stockReserved: 1,
      isAvailable: true,
    },
    {
      id: "variant-2",
      sku: "FAB-EMB-CUSTOM",
      sizeType: "CUSTOM",
      sizeLabel: "Custom measurements",
      priceOverride: 140,
      stockOnHand: 0,
      stockReserved: 0,
      isAvailable: true,
    },
  ],
  images: [
    {
      id: "image-1",
      url: "https://cdn.fabrielle.com/suit-front.webp",
      altText: "Front of suit",
      sortOrder: 0,
      isPrimary: true,
    },
    {
      id: "image-2",
      url: "https://cdn.fabrielle.com/suit-back.webp",
      altText: "Back of suit",
      sortOrder: 1,
      isPrimary: false,
    },
  ],
};

function makeDependencies(options: TestOptions = {}) {
  let queryCount = 0;
  let queryArgs: Record<string, unknown> | null = null;

  const prisma = {
    product: {
      findUnique: async (args: Record<string, unknown>) => {
        queryCount += 1;
        queryArgs = args;
        if (options.databaseError) throw options.databaseError;
        return options.product ?? null;
      },
    },
  };

  const authorization =
    options.authorization ??
    ({
      ok: true,
      user: { id: "admin-1", role: "SUPER_ADMIN", isActive: true },
    } as const);

  return {
    handler: createAdminProductDetailGetHandler({
      requireAdmin: async () => authorization,
      prisma: prisma as unknown as Pick<PrismaClient, "product">,
    }),
    getQueryCount: () => queryCount,
    getQueryArgs: () => queryArgs,
  };
}

function getRequest(id: string) {
  return {
    request: new Request(`http://localhost/api/admin/products/${encodeURIComponent(id)}`),
    context: { params: Promise.resolve({ id }) },
  };
}

test("rejects unauthenticated requests before querying the product", async () => {
  const dependencies = makeDependencies({
    authorization: {
      ok: false,
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    },
  });
  const { request, context } = getRequest("product-1");

  const response = await dependencies.handler(request, context);

  assert.equal(response.status, 401);
  assert.equal(dependencies.getQueryCount(), 0);
});

test("rejects users without admin permission", async () => {
  const dependencies = makeDependencies({
    authorization: {
      ok: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    },
  });
  const { request, context } = getRequest("product-1");

  const response = await dependencies.handler(request, context);

  assert.equal(response.status, 403);
  assert.equal(dependencies.getQueryCount(), 0);
});

test("returns 400 for an invalid product ID without querying Prisma", async () => {
  const dependencies = makeDependencies();
  const { request, context } = getRequest("   ");

  const response = await dependencies.handler(request, context);
  const payload = (await response.json()) as { error: string };

  assert.equal(response.status, 400);
  assert.equal(payload.error, "Invalid product ID.");
  assert.equal(dependencies.getQueryCount(), 0);
});

test("returns 404 when the product does not exist", async () => {
  const dependencies = makeDependencies({ product: null });
  const { request, context } = getRequest("product-missing");

  const response = await dependencies.handler(request, context);

  assert.equal(response.status, 404);
  assert.equal(dependencies.getQueryCount(), 1);
});

test("returns selected product details with related records and deterministic ordering", async () => {
  const dependencies = makeDependencies({ product: productDetail });
  const { request, context } = getRequest("product-1");

  const response = await dependencies.handler(request, context);
  const payload = (await response.json()) as { product: ProductDetail };
  const args = dependencies.getQueryArgs() as {
    where: { id: string };
    select: {
      images: { orderBy: unknown };
      variants: { orderBy: unknown };
      collections: { orderBy: unknown };
      seoTitle: boolean;
      seoDescription: boolean;
    };
  };

  assert.equal(response.status, 200);
  assert.equal(args.where.id, "product-1");
  assert.equal(payload.product.id, "product-1");
  assert.deepEqual(payload.product.category, productDetail.category);
  assert.deepEqual(payload.product.collections, productDetail.collections);
  assert.deepEqual(payload.product.variants, productDetail.variants);
  assert.deepEqual(payload.product.images, productDetail.images);
  assert.equal(payload.product.seoTitle, productDetail.seoTitle);
  assert.equal(payload.product.seoDescription, productDetail.seoDescription);
  assert.equal(payload.product.createdAt, productDetail.createdAt);
  assert.equal(payload.product.updatedAt, productDetail.updatedAt);
  assert.deepEqual(args.select.images.orderBy, [
    { sortOrder: "asc" },
    { id: "asc" },
  ]);
  assert.deepEqual(args.select.variants.orderBy, [
    { sizeType: "asc" },
    { sizeLabel: "asc" },
    { id: "asc" },
  ]);
  assert.deepEqual(args.select.collections.orderBy, [
    { name: "asc" },
    { id: "asc" },
  ]);
  assert.equal(args.select.seoTitle, true);
  assert.equal(args.select.seoDescription, true);
  assert.equal("orderItems" in payload.product, false);
});

test("returns a generic error without exposing database details", async () => {
  const dependencies = makeDependencies({
    databaseError: new Error("sensitive database connection details"),
  });
  const { request, context } = getRequest("product-1");

  const response = await dependencies.handler(request, context);
  const responseBody = await response.text();

  assert.equal(response.status, 500);
  assert.equal(responseBody.includes("sensitive database connection details"), false);
  assert.equal(responseBody, JSON.stringify({ error: "Unable to retrieve product." }));
});
