import assert from "node:assert/strict";
import test from "node:test";

import type { PrismaClient } from "../app/generated/prisma/client";
import { createAdminProductRestorePostHandler } from "../lib/admin-product-restore-handler.mts";

type ProductState = Record<string, unknown>;

type TestOptions = {
  authorization?:
    | { ok: true; user: { id: string; role: "ADMIN" | "SUPER_ADMIN"; isActive: true } }
    | { ok: false; response: Response };
  product?: ProductState | null;
};

function makeDependencies(options: TestOptions = {}) {
  const state: { product: ProductState | null } = {
    product: structuredClone(options.product === undefined ? {
      id: "product-1",
      status: "ARCHIVED",
      name: "Embroidered Lawn Suit",
      variants: [{ id: "variant-1", sku: "FAB-M" }],
      images: [{ id: "image-1", url: "https://cdn.fabrielle.com/suit.webp" }],
      category: { id: "category-1" },
      collections: [{ id: "collection-1" }],
      orderItems: [{ id: "order-item-1", productName: "Embroidered Lawn Suit" }],
      updatedAt: "2026-12-01T00:00:00.000Z",
    } : options.product),
  };
  let transactionCount = 0;
  let updateManyCount = 0;
  let updateCount = 0;

  const transaction = {
    product: {
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; status: "ARCHIVED" };
        data: { status: "DRAFT" };
      }) => {
        updateManyCount += 1;
        if (!state.product || state.product.id !== where.id) return { count: 0 };
        if (state.product.status !== where.status) return { count: 0 };

        state.product = { ...state.product, status: data.status };
        return { count: 1 };
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        if (!state.product || state.product.id !== where.id) return null;
        return { id: state.product.id, status: state.product.status };
      },
      update: async ({ where, data }: {
        where: { id: string };
        data: { status: "DRAFT" };
      }) => {
        updateCount += 1;
        if (!state.product || state.product.id !== where.id) {
          throw { code: "P2025" };
        }
        state.product = { ...state.product, status: data.status };
        return { id: state.product.id, status: state.product.status };
      },
    },
  };

  const prisma = {
    $transaction: async <T,>(
      operation: (transactionClient: typeof transaction) => Promise<T>,
    ): Promise<T> => {
      transactionCount += 1;
      return operation(transaction);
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
    get updateManyCount() {
      return updateManyCount;
    },
    get updateCount() {
      return updateCount;
    },
    handler: createAdminProductRestorePostHandler({
      requireAdmin: async () => authorization,
      prisma: prisma as unknown as Pick<PrismaClient, "$transaction">,
    }),
  };
}

function postRequest(id: string) {
  return {
    request: new Request(
      `http://localhost/api/admin/products/${encodeURIComponent(id)}/restore`,
      { method: "POST" },
    ),
    context: { params: Promise.resolve({ id }) },
  };
}

test("rejects unauthenticated requests before opening a transaction", async () => {
  const dependencies = makeDependencies({
    authorization: {
      ok: false,
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    },
  });
  const { request, context } = postRequest("product-1");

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
  const { request, context } = postRequest("product-1");

  const response = await dependencies.handler(request, context);

  assert.equal(response.status, 403);
  assert.equal(dependencies.transactionCount, 0);
});

test("returns 400 for an invalid product ID", async () => {
  const dependencies = makeDependencies();
  const { request, context } = postRequest("   ");

  const response = await dependencies.handler(request, context);
  const payload = (await response.json()) as { error: string };

  assert.equal(response.status, 400);
  assert.equal(payload.error, "Invalid product ID.");
  assert.equal(dependencies.transactionCount, 0);
});

test("returns 404 when the product does not exist", async () => {
  const dependencies = makeDependencies({ product: null });
  const { request, context } = postRequest("product-missing");

  const response = await dependencies.handler(request, context);

  assert.equal(response.status, 404);
  assert.equal(dependencies.updateManyCount, 1);
});

test("restores an archived product to DRAFT", async () => {
  const dependencies = makeDependencies();
  const { request, context } = postRequest("product-1");

  const response = await dependencies.handler(request, context);
  const payload = (await response.json()) as {
    product: { id: string; status: string };
  };

  assert.equal(response.status, 200);
  assert.deepEqual(payload.product, { id: "product-1", status: "DRAFT" });
  assert.equal(dependencies.state.product?.status, "DRAFT");
  assert.equal(dependencies.updateManyCount, 1);
  assert.equal(dependencies.updateCount, 0);
});

test("leaves a DRAFT product unchanged", async () => {
  const dependencies = makeDependencies({
    product: { id: "product-1", status: "DRAFT", updatedAt: "unchanged" },
  });
  const original = structuredClone(dependencies.state.product);
  const { request, context } = postRequest("product-1");

  const response = await dependencies.handler(request, context);
  const payload = (await response.json()) as {
    product: { id: string; status: string };
  };

  assert.equal(response.status, 200);
  assert.deepEqual(payload.product, { id: "product-1", status: "DRAFT" });
  assert.deepEqual(dependencies.state.product, original);
  assert.equal(dependencies.updateCount, 0);
});

test("leaves an ACTIVE product unchanged and does not publish or downgrade it", async () => {
  const dependencies = makeDependencies({
    product: { id: "product-1", status: "ACTIVE", updatedAt: "unchanged" },
  });
  const original = structuredClone(dependencies.state.product);
  const { request, context } = postRequest("product-1");

  const response = await dependencies.handler(request, context);
  const payload = (await response.json()) as {
    product: { id: string; status: string };
  };

  assert.equal(response.status, 200);
  assert.deepEqual(payload.product, { id: "product-1", status: "ACTIVE" });
  assert.deepEqual(dependencies.state.product, original);
  assert.equal(dependencies.updateCount, 0);
});

test("preserves variants, images, category, collections, and order history", async () => {
  const dependencies = makeDependencies();
  const original = structuredClone(dependencies.state.product);
  const { request, context } = postRequest("product-1");

  const response = await dependencies.handler(request, context);

  assert.equal(response.status, 200);
  assert.deepEqual(dependencies.state.product?.variants, original?.variants);
  assert.deepEqual(dependencies.state.product?.images, original?.images);
  assert.deepEqual(dependencies.state.product?.category, original?.category);
  assert.deepEqual(dependencies.state.product?.collections, original?.collections);
  assert.deepEqual(dependencies.state.product?.orderItems, original?.orderItems);
  assert.equal(dependencies.state.product?.name, original?.name);
  assert.equal(dependencies.state.product?.status, "DRAFT");
});

test("returns a generic error without exposing database details", async () => {
  const failingPrisma = {
    $transaction: async () => {
      throw new Error("sensitive database connection details");
    },
  };
  const failingHandler = createAdminProductRestorePostHandler({
    requireAdmin: async () => ({ ok: true }),
    prisma: failingPrisma as unknown as Pick<PrismaClient, "$transaction">,
  });
  const { request, context } = postRequest("product-1");

  const response = await failingHandler(request, context);
  const responseBody = await response.text();

  assert.equal(response.status, 500);
  assert.equal(responseBody.includes("sensitive database connection details"), false);
  assert.equal(responseBody, JSON.stringify({ error: "Unable to restore product." }));
});
