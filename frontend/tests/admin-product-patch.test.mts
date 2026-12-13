import assert from "node:assert/strict";
import test from "node:test";

import type { PrismaClient } from "../app/generated/prisma/client";
import { createAdminProductPatchHandler } from "../lib/admin-product-patch-handler.mts";

type ProductState = Record<string, unknown>;

type TestOptions = {
  authorization?:
    | { ok: true; user: { id: string; role: "ADMIN" | "SUPER_ADMIN"; isActive: true } }
    | { ok: false; response: Response };
  product?: ProductState | null;
  categoryIds?: string[];
  collectionIds?: string[];
  slugConflict?: string;
  updateError?: unknown;
};

const existingProduct: ProductState = {
  id: "product-1",
  name: "Embroidered Lawn Suit",
  slug: "embroidered-lawn-suit",
  description: "Existing description",
  shortDescription: "Existing short description",
  price: 100,
  compareAtPrice: 130,
  status: "ACTIVE",
  isFeatured: false,
  seoTitle: "Existing SEO title",
  seoDescription: "Existing SEO description",
  categoryId: "category-1",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  category: { id: "category-1", name: "Ready to Wear", slug: "ready-to-wear" },
  collections: [{ id: "collection-1", name: "Eid Edit", slug: "eid-edit" }],
  variants: [{ id: "variant-1", sku: "FAB-M", sizeLabel: "M" }],
  images: [{ id: "image-1", url: "https://cdn.fabrielle.com/suit.webp" }],
};

function makeDependencies(options: TestOptions = {}) {
  const state: { product: ProductState | null } = {
    product: structuredClone(options.product === undefined ? existingProduct : options.product),
  };
  let transactionCount = 0;
  let updateCount = 0;
  let lastUpdateArgs: Record<string, unknown> | null = null;
  const categoryIds = options.categoryIds ?? ["category-1", "category-2"];
  const collectionIds = options.collectionIds ?? ["collection-1", "collection-2"];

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
      findUnique: async ({ where }: { where: { id?: string; slug?: string } }) => {
        if (where.id !== undefined) {
          return state.product
            ? {
                id: state.product.id,
                price: state.product.price,
                compareAtPrice: state.product.compareAtPrice,
              }
            : null;
        }

        if (where.slug === options.slugConflict) return { id: "other-product" };
        if (state.product && where.slug === state.product.slug) {
          return { id: state.product.id };
        }
        return null;
      },
      update: async (args: Record<string, unknown>) => {
        updateCount += 1;
        lastUpdateArgs = args;

        if (state.product) {
          state.product = {
            ...state.product,
            ...(args.data as Record<string, unknown>),
          };
        }

        if (options.updateError) throw options.updateError;
        return state.product;
      },
    },
  };

  const prisma = {
    $transaction: async <T,>(
      operation: (transactionClient: typeof transaction) => Promise<T>,
    ): Promise<T> => {
      transactionCount += 1;
      const snapshot = structuredClone(state.product);

      try {
        return await operation(transaction);
      } catch (error) {
        state.product = snapshot;
        throw error;
      }
    },
  };

  const authorization =
    options.authorization ??
    ({
      ok: true,
      user: { id: "admin-1", role: "ADMIN", isActive: true },
    } as const);

  return {
    state,
    get transactionCount() {
      return transactionCount;
    },
    get updateCount() {
      return updateCount;
    },
    get lastUpdateArgs() {
      return lastUpdateArgs;
    },
    handler: createAdminProductPatchHandler({
      requireAdmin: async () => authorization,
      prisma: prisma as unknown as Pick<PrismaClient, "$transaction">,
    }),
  };
}

function patchRequest(body: unknown, id = "product-1") {
  return {
    request: new Request(`http://localhost/api/admin/products/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    context: { params: Promise.resolve({ id }) },
  };
}

function updateData(dependencies: ReturnType<typeof makeDependencies>) {
  assert.ok(dependencies.lastUpdateArgs);
  return dependencies.lastUpdateArgs.data as Record<string, unknown>;
}

test("rejects unauthenticated requests before opening a transaction", async () => {
  const dependencies = makeDependencies({
    authorization: {
      ok: false,
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    },
  });
  const { request, context } = patchRequest({ name: "Updated" });

  const response = await dependencies.handler(request, context);

  assert.equal(response.status, 401);
  assert.equal(dependencies.transactionCount, 0);
});

test("rejects users without admin permission", async () => {
  const dependencies = makeDependencies({
    authorization: {
      ok: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    },
  });
  const { request, context } = patchRequest({ name: "Updated" });

  const response = await dependencies.handler(request, context);

  assert.equal(response.status, 403);
  assert.equal(dependencies.transactionCount, 0);
});

test("rejects invalid IDs and empty payloads", async () => {
  const invalidIdDependencies = makeDependencies();
  const invalidIdRequest = patchRequest({ name: "Updated" }, "   ");
  const invalidIdResponse = await invalidIdDependencies.handler(
    invalidIdRequest.request,
    invalidIdRequest.context,
  );
  assert.equal(invalidIdResponse.status, 400);
  assert.equal(invalidIdDependencies.transactionCount, 0);

  const emptyDependencies = makeDependencies();
  const emptyRequest = patchRequest({});
  const emptyResponse = await emptyDependencies.handler(
    emptyRequest.request,
    emptyRequest.context,
  );
  assert.equal(emptyResponse.status, 400);
  assert.equal(emptyDependencies.transactionCount, 0);
});

test("returns 404 when the product does not exist", async () => {
  const dependencies = makeDependencies({ product: null });
  const { request, context } = patchRequest({ name: "Updated" });

  const response = await dependencies.handler(request, context);

  assert.equal(response.status, 404);
  assert.equal(dependencies.updateCount, 0);
});

test("updates only supplied scalar fields and preserves omitted fields and relations", async () => {
  const dependencies = makeDependencies();
  const { request, context } = patchRequest({ name: "Updated suit name" });

  const response = await dependencies.handler(request, context);
  const payload = (await response.json()) as { product: ProductState };
  const data = updateData(dependencies);

  assert.equal(response.status, 200);
  assert.deepEqual(data, { name: "Updated suit name" });
  assert.equal(payload.product.name, "Updated suit name");
  assert.equal(payload.product.price, existingProduct.price);
  assert.equal(payload.product.seoTitle, existingProduct.seoTitle);
  assert.deepEqual(payload.product.category, existingProduct.category);
  assert.deepEqual(payload.product.collections, existingProduct.collections);
  assert.deepEqual(payload.product.variants, existingProduct.variants);
  assert.deepEqual(payload.product.images, existingProduct.images);
  assert.equal(dependencies.transactionCount, 1);
});

test("updates category and replaces collections only when explicitly supplied", async () => {
  const dependencies = makeDependencies();
  const { request, context } = patchRequest({
    categoryId: "category-2",
    collectionIds: ["collection-2"],
  });

  const response = await dependencies.handler(request, context);
  const data = updateData(dependencies);

  assert.equal(response.status, 200);
  assert.deepEqual(data.category, { connect: { id: "category-2" } });
  assert.deepEqual(data.collections, { set: [{ id: "collection-2" }] });

  const clearingDependencies = makeDependencies();
  const clearingRequest = patchRequest({ categoryId: null, collectionIds: [] });
  const clearingResponse = await clearingDependencies.handler(
    clearingRequest.request,
    clearingRequest.context,
  );
  const clearingData = updateData(clearingDependencies);

  assert.equal(clearingResponse.status, 200);
  assert.deepEqual(clearingData.category, { disconnect: true });
  assert.deepEqual(clearingData.collections, { set: [] });
});

test("rejects missing category or collection references", async () => {
  const categoryDependencies = makeDependencies({ categoryIds: ["category-1"] });
  const categoryRequest = patchRequest({ categoryId: "missing-category" });
  const categoryResponse = await categoryDependencies.handler(
    categoryRequest.request,
    categoryRequest.context,
  );
  assert.equal(categoryResponse.status, 400);
  assert.equal(categoryDependencies.updateCount, 0);

  const collectionDependencies = makeDependencies({ collectionIds: ["collection-1"] });
  const collectionRequest = patchRequest({ collectionIds: ["missing-collection"] });
  const collectionResponse = await collectionDependencies.handler(
    collectionRequest.request,
    collectionRequest.context,
  );
  assert.equal(collectionResponse.status, 400);
  assert.equal(collectionDependencies.updateCount, 0);
});

test("checks compare-at price against the effective stored or updated price", async () => {
  for (const body of [
    { price: 140 },
    { compareAtPrice: 90 },
    { price: 120, compareAtPrice: 120 },
  ]) {
    const dependencies = makeDependencies();
    const { request, context } = patchRequest(body);
    const response = await dependencies.handler(request, context);

    assert.equal(response.status, 400);
    assert.equal(dependencies.updateCount, 0);
  }

  for (const body of [
    { price: 120 },
    { compareAtPrice: 125 },
    { compareAtPrice: null },
  ]) {
    const dependencies = makeDependencies();
    const { request, context } = patchRequest(body);
    const response = await dependencies.handler(request, context);

    assert.equal(response.status, 200);
    assert.equal(dependencies.updateCount, 1);
  }
});

test("does not accept or modify variants or images from PATCH payloads", async () => {
  for (const body of [{ variants: [] }, { images: [] }]) {
    const dependencies = makeDependencies();
    const { request, context } = patchRequest(body);
    const response = await dependencies.handler(request, context);

    assert.equal(response.status, 400);
    assert.equal(dependencies.updateCount, 0);
  }
});

test("returns conflict for a duplicate slug", async () => {
  const dependencies = makeDependencies({ slugConflict: "another-suit" });
  const { request, context } = patchRequest({ slug: "another-suit" });

  const response = await dependencies.handler(request, context);

  assert.equal(response.status, 409);
  assert.equal(dependencies.updateCount, 0);
});

test("rolls back and hides details when an update fails", async () => {
  const dependencies = makeDependencies({
    updateError: new Error("sensitive database details"),
  });
  const original = structuredClone(existingProduct);
  const { request, context } = patchRequest({ name: "Partially applied name" });

  const response = await dependencies.handler(request, context);
  const body = await response.text();

  assert.equal(response.status, 500);
  assert.equal(body.includes("sensitive database details"), false);
  assert.deepEqual(dependencies.state.product, original);
});
