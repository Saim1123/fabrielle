import assert from "node:assert/strict";
import test from "node:test";

import type { PrismaClient } from "../app/generated/prisma/client";
import {
  createAdminProductVariantDeleteHandler,
  createAdminProductVariantPatchHandler,
  createAdminProductVariantPostHandler,
} from "../lib/admin-product-variant-handlers.mts";

type VariantState = {
  id: string;
  productId: string;
  sku: string;
  sizeType: "STANDARD" | "CUSTOM";
  sizeLabel: string;
  priceOverride: number | null;
  stockOnHand: number;
  stockReserved: number;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
};

type TestOptions = {
  authorization?:
    | { ok: true; user: { id: string; role: "ADMIN" | "SUPER_ADMIN"; isActive: true } }
    | { ok: false; response: Response };
  productIds?: string[];
  variants?: VariantState[];
  orderItemVariantIds?: string[];
};

const initialVariant: VariantState = {
  id: "variant-1",
  productId: "product-1",
  sku: "FAB-M",
  sizeType: "STANDARD",
  sizeLabel: "M",
  priceOverride: null,
  stockOnHand: 5,
  stockReserved: 2,
  isAvailable: true,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
};

function selectedVariant(variant: VariantState) {
  return {
    id: variant.id,
    sku: variant.sku,
    sizeType: variant.sizeType,
    sizeLabel: variant.sizeLabel,
    priceOverride: variant.priceOverride,
    stockOnHand: variant.stockOnHand,
    stockReserved: variant.stockReserved,
    isAvailable: variant.isAvailable,
    createdAt: variant.createdAt,
    updatedAt: variant.updatedAt,
  };
}

function makeDependencies(options: TestOptions = {}) {
  const state = {
    productIds: [...(options.productIds ?? ["product-1"])],
    variants: structuredClone(options.variants ?? [initialVariant]),
    orderItemVariantIds: [...(options.orderItemVariantIds ?? [])],
    transactionCount: 0,
    orderItemCountCalls: 0,
    deleteCalls: 0,
    lastCreateData: null as Record<string, unknown> | null,
    lastUpdateData: null as Record<string, unknown> | null,
    lastDeleteIsolationLevel: null as string | null,
  };

  const transaction = {
    product: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        state.productIds.includes(where.id) ? { id: where.id } : null,
    },
    productVariant: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        state.lastCreateData = data;
        const productRelation = data.product as { connect: { id: string } };
        const productId = productRelation.connect.id;
        const candidate = {
          id: "variant-created",
          productId,
          sku: data.sku as string,
          sizeType: data.sizeType as VariantState["sizeType"],
          sizeLabel: data.sizeLabel as string,
          priceOverride: data.priceOverride as number | null,
          stockOnHand: data.stockOnHand as number,
          stockReserved: data.stockReserved as number,
          isAvailable: data.isAvailable as boolean,
          createdAt: "2026-12-03T00:00:00.000Z",
          updatedAt: "2026-12-03T00:00:00.000Z",
        } satisfies VariantState;

        if (
          state.variants.some(
            (variant) =>
              variant.sku === candidate.sku ||
              (variant.productId === candidate.productId &&
                variant.sizeType === candidate.sizeType &&
                variant.sizeLabel === candidate.sizeLabel),
          )
        ) {
          throw { code: "P2002", meta: { target: ["sku"] } };
        }

        state.variants.push(candidate);
        return selectedVariant(candidate);
      },
      findFirst: async ({ where }: {
        where: { id: string; productId: string };
      }) =>
        state.variants.find(
          (variant) => variant.id === where.id && variant.productId === where.productId,
        ) ?? null,
      update: async ({
        where,
        data,
      }: {
        where: { id: string; productId: string };
        data: Record<string, unknown>;
      }) => {
        const variant = state.variants.find(
          (item) => item.id === where.id && item.productId === where.productId,
        );
        if (!variant) throw { code: "P2025" };

        state.lastUpdateData = data;
        const updated = { ...variant, ...data } as VariantState;
        if (
          state.variants.some(
            (item) =>
              item.id !== updated.id &&
              (item.sku === updated.sku ||
                (item.productId === updated.productId &&
                  item.sizeType === updated.sizeType &&
                  item.sizeLabel === updated.sizeLabel)),
          )
        ) {
          throw { code: "P2002", meta: { target: ["sku"] } };
        }

        state.variants[state.variants.indexOf(variant)] = updated;
        return selectedVariant(updated);
      },
      delete: async ({ where }: { where: { id: string; productId: string } }) => {
        const variantIndex = state.variants.findIndex(
          (variant) => variant.id === where.id && variant.productId === where.productId,
        );
        if (variantIndex < 0) throw { code: "P2025" };
        state.deleteCalls += 1;
        const [deleted] = state.variants.splice(variantIndex, 1);
        return { id: deleted?.id };
      },
    },
    orderItem: {
      count: async ({ where }: { where: { variantId: string } }) => {
        state.orderItemCountCalls += 1;
        return state.orderItemVariantIds.filter((id) => id === where.variantId).length;
      },
    },
  };

  const prisma = {
    $transaction: async <T,>(
      operation: (transactionClient: typeof transaction) => Promise<T>,
      transactionOptions?: { isolationLevel?: string },
    ): Promise<T> => {
      state.transactionCount += 1;
      if (transactionOptions?.isolationLevel) {
        state.lastDeleteIsolationLevel = transactionOptions.isolationLevel;
      }
      const snapshot = structuredClone({
        productIds: state.productIds,
        variants: state.variants,
        orderItemVariantIds: state.orderItemVariantIds,
      });

      try {
        return await operation(transaction);
      } catch (error) {
        state.productIds = snapshot.productIds;
        state.variants = snapshot.variants;
        state.orderItemVariantIds = snapshot.orderItemVariantIds;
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
  const dependencies = {
    requireAdmin: async () => authorization,
    prisma: prisma as unknown as Pick<PrismaClient, "$transaction">,
  };

  return {
    state,
    handlers: {
      post: createAdminProductVariantPostHandler(dependencies),
      patch: createAdminProductVariantPatchHandler(dependencies),
      delete: createAdminProductVariantDeleteHandler(dependencies),
    },
  };
}

function postRequest(body: unknown, id = "product-1") {
  return {
    request: new Request(`http://localhost/api/admin/products/${encodeURIComponent(id)}/variants`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    context: { params: Promise.resolve({ id }) },
  };
}

function variantRequest(method: "PATCH" | "DELETE", id = "product-1", variantId = "variant-1", body?: unknown) {
  return {
    request: new Request(
      `http://localhost/api/admin/products/${encodeURIComponent(id)}/variants/${encodeURIComponent(variantId)}`,
      {
        method,
        ...(method === "PATCH"
          ? {
              headers: { "content-type": "application/json" },
              body: JSON.stringify(body),
            }
          : {}),
      },
    ),
    context: { params: Promise.resolve({ id, variantId }) },
  };
}

test("requires admin authorization for create, update, and delete", async () => {
  for (const [status, error] of [[401, "Unauthorized"], [403, "Forbidden"]] as const) {
    const dependencies = makeDependencies({
      authorization: {
        ok: false,
        response: Response.json({ error }, { status }),
      },
    });
    const post = postRequest({
      sizeType: "STANDARD",
      sizeLabel: "L",
      sku: "FAB-L",
    });
    const patch = variantRequest("PATCH", "product-1", "variant-1", {
      sizeLabel: "Large",
    });
    const remove = variantRequest("DELETE");

    assert.equal((await dependencies.handlers.post(post.request, post.context)).status, status);
    assert.equal((await dependencies.handlers.patch(patch.request, patch.context)).status, status);
    assert.equal((await dependencies.handlers.delete(remove.request, remove.context)).status, status);
    assert.equal(dependencies.state.transactionCount, 0);
  }
});

test("validates product and variant IDs before database operations", async () => {
  const dependencies = makeDependencies();
  const invalidProduct = postRequest({ sizeType: "STANDARD", sizeLabel: "L", sku: "FAB-L" }, " ");
  const invalidPatchProduct = variantRequest("PATCH", " ", "variant-1", { sizeLabel: "L" });
  const invalidVariant = variantRequest("PATCH", "product-1", " ", { sizeLabel: "L" });
  const invalidDelete = variantRequest("DELETE", "product-1", " ");

  assert.equal((await dependencies.handlers.post(invalidProduct.request, invalidProduct.context)).status, 400);
  assert.equal((await dependencies.handlers.patch(invalidPatchProduct.request, invalidPatchProduct.context)).status, 400);
  assert.equal((await dependencies.handlers.patch(invalidVariant.request, invalidVariant.context)).status, 400);
  assert.equal((await dependencies.handlers.delete(invalidDelete.request, invalidDelete.context)).status, 400);
  assert.equal(dependencies.state.transactionCount, 0);
});

test("returns 404 when the product does not exist", async () => {
  const dependencies = makeDependencies({ productIds: [] });
  const request = postRequest({
    sizeType: "STANDARD",
    sizeLabel: "L",
    sku: "FAB-L",
  });

  const response = await dependencies.handlers.post(request.request, request.context);

  assert.equal(response.status, 404);
  assert.equal(dependencies.state.variants.length, 1);
});

test("creates a variant with intentional response fields", async () => {
  const dependencies = makeDependencies();
  const request = postRequest({
    sizeType: "CUSTOM",
    sizeLabel: "Custom measurements",
    sku: "FAB-CUSTOM",
    priceOverride: 145.5,
    stockOnHand: 4,
    stockReserved: 1,
    isAvailable: true,
  });

  const response = await dependencies.handlers.post(request.request, request.context);
  const payload = (await response.json()) as {
    variant: Record<string, unknown>;
  };

  assert.equal(response.status, 201);
  assert.equal(payload.variant.id, "variant-created");
  assert.equal(payload.variant.sizeType, "CUSTOM");
  assert.equal(payload.variant.stockOnHand, 4);
  assert.equal("productId" in payload.variant, false);
  assert.equal("orderItems" in payload.variant, false);
  assert.equal(dependencies.state.variants.length, 2);
});

test("rejects duplicate SKUs with 409", async () => {
  const dependencies = makeDependencies();
  const request = postRequest({
    sizeType: "CUSTOM",
    sizeLabel: "Custom measurements",
    sku: "FAB-M",
  });

  const response = await dependencies.handlers.post(request.request, request.context);
  const payload = (await response.json()) as { error: string };

  assert.equal(response.status, 409);
  assert.match(payload.error, /variant.*already exists/i);
  assert.equal(dependencies.state.variants.length, 1);
});

test("rejects invalid inventory values when creating variants", async () => {
  const dependencies = makeDependencies();
  for (const stock of [
    { stockOnHand: -1, stockReserved: 0 },
    { stockOnHand: 1, stockReserved: 2 },
  ]) {
    const request = postRequest({
      sizeType: "STANDARD",
      sizeLabel: "L",
      sku: `FAB-L-${stock.stockOnHand}`,
      ...stock,
    });
    const response = await dependencies.handlers.post(request.request, request.context);
    assert.equal(response.status, 400);
  }
  assert.equal(dependencies.state.variants.length, 1);
});

test("patches supplied fields only and preserves omitted values", async () => {
  const dependencies = makeDependencies();
  const request = variantRequest("PATCH", "product-1", "variant-1", {
    sizeLabel: "Medium",
  });

  const response = await dependencies.handlers.patch(request.request, request.context);
  const payload = (await response.json()) as { variant: VariantState };

  assert.equal(response.status, 200);
  assert.deepEqual(dependencies.state.lastUpdateData, { sizeLabel: "Medium" });
  assert.equal(payload.variant.sizeLabel, "Medium");
  assert.equal(payload.variant.sku, initialVariant.sku);
  assert.equal(payload.variant.stockOnHand, initialVariant.stockOnHand);
  assert.equal(payload.variant.stockReserved, initialVariant.stockReserved);
});

test("applies partial inventory updates against the existing stock values", async () => {
  const invalid = makeDependencies();
  const overReserved = variantRequest("PATCH", "product-1", "variant-1", {
    stockOnHand: 1,
  });
  assert.equal((await invalid.handlers.patch(overReserved.request, overReserved.context)).status, 400);
  assert.equal(invalid.state.lastUpdateData, null);

  const valid = makeDependencies();
  const update = variantRequest("PATCH", "product-1", "variant-1", {
    stockOnHand: 4,
  });
  const response = await valid.handlers.patch(update.request, update.context);
  const payload = (await response.json()) as { variant: VariantState };

  assert.equal(response.status, 200);
  assert.equal(payload.variant.stockOnHand, 4);
  assert.equal(payload.variant.stockReserved, 2);
  assert.deepEqual(valid.state.lastUpdateData, { stockOnHand: 4 });
});

test("returns 404 for missing variants and variants owned by another product", async () => {
  const missing = makeDependencies();
  const missingRequest = variantRequest("PATCH", "product-1", "missing-variant", {
    sizeLabel: "Large",
  });
  assert.equal((await missing.handlers.patch(missingRequest.request, missingRequest.context)).status, 404);

  const wrongParent = makeDependencies({
    variants: [{ ...initialVariant, productId: "product-2" }],
  });
  const patch = variantRequest("PATCH", "product-1", "variant-1", {
    sizeLabel: "Large",
  });
  const remove = variantRequest("DELETE", "product-1", "variant-1");
  assert.equal((await wrongParent.handlers.patch(patch.request, patch.context)).status, 404);
  assert.equal((await wrongParent.handlers.delete(remove.request, remove.context)).status, 404);
  assert.equal(wrongParent.state.variants.length, 1);
});

test("rejects deleting a variant referenced by an order item", async () => {
  const dependencies = makeDependencies({ orderItemVariantIds: ["variant-1"] });
  const request = variantRequest("DELETE");

  const response = await dependencies.handlers.delete(request.request, request.context);
  const payload = (await response.json()) as { error: string };

  assert.equal(response.status, 409);
  assert.match(payload.error, /order items/i);
  assert.equal(dependencies.state.variants.length, 1);
  assert.equal(dependencies.state.deleteCalls, 0);
  assert.equal(dependencies.state.orderItemCountCalls, 1);
  assert.equal(dependencies.state.lastDeleteIsolationLevel, "Serializable");
});

test("deletes a variant without order references", async () => {
  const dependencies = makeDependencies();
  const request = variantRequest("DELETE");

  const response = await dependencies.handlers.delete(request.request, request.context);
  const payload = (await response.json()) as { variant: { id: string } };

  assert.equal(response.status, 200);
  assert.deepEqual(payload.variant, { id: "variant-1" });
  assert.equal(dependencies.state.variants.length, 0);
  assert.equal(dependencies.state.deleteCalls, 1);
  assert.equal(dependencies.state.lastDeleteIsolationLevel, "Serializable");
});
