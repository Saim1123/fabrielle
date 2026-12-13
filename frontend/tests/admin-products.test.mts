import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "../app/generated/prisma/client";
import { createAdminProductPostHandler } from "../lib/admin-product-handler.mts";

type TestProduct = Record<string, unknown>;

type TestState = {
  products: TestProduct[];
  transactionCount: number;
  createCalls: number;
  lastCreateArgs: Record<string, unknown> | null;
};

type TestOptions = {
  authorization?:
    | { ok: true; user: { id: string; role: "ADMIN"; isActive: true } }
    | { ok: false; response: Response };
  categoryIds?: string[];
  collectionIds?: string[];
  existingSlug?: string;
  createError?: unknown;
};

const validProduct = {
  name: "Embroidered Lawn Suit",
  slug: "embroidered-lawn-suit",
  price: 125.5,
  categoryId: "category-1",
  collectionIds: ["collection-1"],
  variants: [
    {
      sizeType: "STANDARD",
      sizeLabel: "M",
      sku: "FAB-EMB-M",
      stockOnHand: 8,
      stockReserved: 1,
    },
  ],
  images: [
    {
      url: "https://cdn.fabrielle.com/embroidered-lawn.webp",
      altText: "Embroidered lawn suit",
      sortOrder: 0,
      isPrimary: true,
    },
  ],
};

function makeDependencies(options: TestOptions = {}) {
  const state: TestState = {
    products: [],
    transactionCount: 0,
    createCalls: 0,
    lastCreateArgs: null,
  };
  const categoryIds = options.categoryIds ?? ["category-1"];
  const collectionIds = options.collectionIds ?? ["collection-1"];

  const transaction = {
    category: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        categoryIds.includes(where.id) ? { id: where.id } : null,
    },
    collection: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in
          .filter((id) => collectionIds.includes(id))
          .map((id) => ({ id })),
    },
    product: {
      findUnique: async ({ where }: { where: { slug: string } }) =>
        where.slug === options.existingSlug ? { id: "existing-product" } : null,
      create: async (args: Record<string, unknown>) => {
        state.createCalls += 1;
        state.lastCreateArgs = args;

        const data = args.data as Record<string, unknown>;
        const product = { id: "created-product", ...data };
        state.products.push(product);

        if (options.createError) throw options.createError;

        return product;
      },
    },
  };

  const prisma = {
    $transaction: async <T,>(
      operation: (transactionClient: typeof transaction) => Promise<T>,
    ): Promise<T> => {
      state.transactionCount += 1;
      const originalProducts = [...state.products];

      try {
        return await operation(transaction);
      } catch (error) {
        state.products = originalProducts;
        throw error;
      }
    },
  };

  const authorization =
    options.authorization ??
    ({
      ok: true,
      user: { id: "admin-1", role: "ADMIN", isActive: true },
    });

  return {
    state,
    handler: createAdminProductPostHandler({
      requireAdmin: async () => authorization,
      prisma: prisma as unknown as Pick<PrismaClient, "$transaction">,
    }),
  };
}

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/admin/products", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("rejects unauthenticated requests before reading or writing product data", async () => {
  const { handler, state } = makeDependencies({
    authorization: {
      ok: false,
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    },
  });

  const response = await handler(jsonRequest(validProduct));

  assert.equal(response.status, 401);
  assert.equal(state.transactionCount, 0);
});

test("rejects users without admin permissions", async () => {
  const { handler, state } = makeDependencies({
    authorization: {
      ok: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    },
  });

  const response = await handler(jsonRequest(validProduct));

  assert.equal(response.status, 403);
  assert.equal(state.transactionCount, 0);
});

test("rejects invalid product data without opening a transaction", async () => {
  const { handler, state } = makeDependencies();

  const response = await handler(jsonRequest({ ...validProduct, price: -1 }));
  const payload = (await response.json()) as { error: string };

  assert.equal(response.status, 400);
  assert.equal(payload.error, "Invalid product data.");
  assert.equal(state.transactionCount, 0);
});

test("rejects missing category and collection references", async () => {
  const missingCategory = makeDependencies({ categoryIds: [] });
  const categoryResponse = await missingCategory.handler(jsonRequest(validProduct));
  assert.equal(categoryResponse.status, 400);
  assert.equal(missingCategory.state.createCalls, 0);

  const missingCollection = makeDependencies({ collectionIds: [] });
  const collectionResponse = await missingCollection.handler(jsonRequest(validProduct));
  assert.equal(collectionResponse.status, 400);
  assert.equal(missingCollection.state.createCalls, 0);
});

test("returns conflict for duplicate product slugs", async () => {
  const { handler, state } = makeDependencies({ existingSlug: validProduct.slug });

  const response = await handler(jsonRequest(validProduct));

  assert.equal(response.status, 409);
  assert.equal(state.createCalls, 0);
});

test("maps a concurrent unique-slug violation to a safe conflict response", async () => {
  const { handler } = makeDependencies({
    createError: { code: "P2002", meta: { target: ["slug"] } },
  });

  const response = await handler(jsonRequest(validProduct));
  const payload = (await response.json()) as { error: string };

  assert.equal(response.status, 409);
  assert.match(payload.error, /slug already exists/i);
  assert.equal(JSON.stringify(payload).includes("P2002"), false);
});

test("creates product, variants, images, category, and collections together", async () => {
  const { handler, state } = makeDependencies();

  const response = await handler(jsonRequest(validProduct));
  const payload = (await response.json()) as {
    product: { id: string; slug: string };
  };
  const createArgs = state.lastCreateArgs as {
    data: {
      category: { connect: { id: string } };
      collections: { connect: Array<{ id: string }> };
      variants: { create: Array<{ sku: string }> };
      images: { create: Array<{ url: string }> };
    };
  };

  assert.equal(response.status, 201);
  assert.equal(payload.product.id, "created-product");
  assert.equal(payload.product.slug, validProduct.slug);
  assert.equal(state.transactionCount, 1);
  assert.equal(createArgs.data.category.connect.id, "category-1");
  assert.deepEqual(createArgs.data.collections.connect, [{ id: "collection-1" }]);
  assert.equal(createArgs.data.variants.create[0]?.sku, "FAB-EMB-M");
  assert.equal(
    createArgs.data.images.create[0]?.url,
    "https://cdn.fabrielle.com/embroidered-lawn.webp",
  );
});

test("rolls back partial state when nested creation fails", async () => {
  const { handler, state } = makeDependencies({
    createError: new Error("nested image insert failed"),
  });

  const response = await handler(jsonRequest(validProduct));
  const payload = (await response.json()) as { error: string };

  assert.equal(response.status, 500);
  assert.equal(payload.error, "Unable to create product.");
  assert.deepEqual(state.products, []);
  assert.equal(state.transactionCount, 1);
});
