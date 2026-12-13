import assert from "node:assert/strict";
import test from "node:test";

import type { PrismaClient } from "../app/generated/prisma/client";
import {
  createAdminProductImageDeleteHandler,
  createAdminProductImagePatchHandler,
  createAdminProductImagePostHandler,
} from "../lib/admin-product-image-handlers.mts";

type ImageState = {
  id: string;
  productId: string;
  url: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: string;
};

type ImageWhere = {
  id?: string | { not: string };
  productId?: string;
  isPrimary?: boolean;
};

type TestOptions = {
  authorization?:
    | { ok: true; user: { id: string; role: "ADMIN" | "SUPER_ADMIN"; isActive: true } }
    | { ok: false; response: Response };
  productIds?: string[];
  images?: ImageState[];
};

const existingImages: ImageState[] = [
  {
    id: "image-1",
    productId: "product-1",
    url: "https://cdn.fabrielle.com/front.webp",
    altText: "Front",
    sortOrder: 0,
    isPrimary: true,
    createdAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "image-2",
    productId: "product-1",
    url: "https://cdn.fabrielle.com/back.webp",
    altText: "Back",
    sortOrder: 1,
    isPrimary: false,
    createdAt: "2026-12-02T00:00:00.000Z",
  },
];

function selectedImage(image: ImageState) {
  return {
    id: image.id,
    url: image.url,
    altText: image.altText,
    sortOrder: image.sortOrder,
    isPrimary: image.isPrimary,
    createdAt: image.createdAt,
  };
}

function matchesWhere(image: ImageState, where: ImageWhere): boolean {
  if (typeof where.id === "string" && image.id !== where.id) return false;
  if (typeof where.id === "object" && image.id === where.id.not) return false;
  if (where.productId !== undefined && image.productId !== where.productId) return false;
  if (where.isPrimary !== undefined && image.isPrimary !== where.isPrimary) return false;
  return true;
}

function makeDependencies(options: TestOptions = {}) {
  const state = {
    productIds: [...(options.productIds ?? ["product-1"])],
    images: structuredClone(options.images ?? existingImages),
    transactionCount: 0,
    updateManyCount: 0,
    deleteCount: 0,
    lastIsolationLevel: null as string | null,
  };
  let nextImageId = 1;

  const transaction = {
    product: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        state.productIds.includes(where.id) ? { id: where.id } : null,
    },
    productImage: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const productRelation = data.product as { connect: { id: string } };
        const image: ImageState = {
          id: `image-created-${nextImageId++}`,
          productId: productRelation.connect.id,
          url: data.url as string,
          altText: data.altText as string | null,
          sortOrder: data.sortOrder as number,
          isPrimary: data.isPrimary as boolean,
          createdAt: "2026-12-03T00:00:00.000Z",
        };
        state.images.push(image);
        return selectedImage(image);
      },
      findFirst: async ({ where, orderBy }: {
        where: ImageWhere;
        orderBy?: Array<Record<string, "asc" | "desc">>;
      }) => {
        const matches = state.images.filter((image) => matchesWhere(image, where));
        if (orderBy) {
          matches.sort((left, right) => {
            for (const order of orderBy) {
              if (order.sortOrder) {
                const delta = left.sortOrder - right.sortOrder;
                if (delta !== 0) return order.sortOrder === "asc" ? delta : -delta;
              }
              if (order.id) {
                const delta = left.id.localeCompare(right.id);
                if (delta !== 0) return order.id === "asc" ? delta : -delta;
              }
            }
            return 0;
          });
        }
        return matches[0] ?? null;
      },
      updateMany: async ({ where, data }: {
        where: ImageWhere;
        data: Record<string, unknown>;
      }) => {
        state.updateManyCount += 1;
        let count = 0;
        for (const [index, image] of state.images.entries()) {
          if (matchesWhere(image, where)) {
            state.images[index] = { ...image, ...data } as ImageState;
            count += 1;
          }
        }
        return { count };
      },
      update: async ({ where, data }: {
        where: { id: string; productId: string };
        data: Record<string, unknown>;
      }) => {
        const index = state.images.findIndex(
          (image) => image.id === where.id && image.productId === where.productId,
        );
        if (index < 0) throw { code: "P2025" };
        state.images[index] = { ...state.images[index]!, ...data } as ImageState;
        return selectedImage(state.images[index]!);
      },
      delete: async ({ where }: { where: { id: string; productId: string } }) => {
        const index = state.images.findIndex(
          (image) => image.id === where.id && image.productId === where.productId,
        );
        if (index < 0) throw { code: "P2025" };
        state.deleteCount += 1;
        const [image] = state.images.splice(index, 1);
        return { id: image?.id };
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
        state.lastIsolationLevel = transactionOptions.isolationLevel;
      }
      const snapshot = structuredClone({
        productIds: state.productIds,
        images: state.images,
      });

      try {
        return await operation(transaction);
      } catch (error) {
        state.productIds = snapshot.productIds;
        state.images = snapshot.images;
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
      post: createAdminProductImagePostHandler(dependencies),
      patch: createAdminProductImagePatchHandler(dependencies),
      delete: createAdminProductImageDeleteHandler(dependencies),
    },
  };
}

function postRequest(body: unknown, id = "product-1") {
  return {
    request: new Request(`http://localhost/api/admin/products/${encodeURIComponent(id)}/images`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    context: { params: Promise.resolve({ id }) },
  };
}

function imageRequest(
  method: "PATCH" | "DELETE",
  id = "product-1",
  imageId = "image-1",
  body?: unknown,
) {
  return {
    request: new Request(
      `http://localhost/api/admin/products/${encodeURIComponent(id)}/images/${encodeURIComponent(imageId)}`,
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
    context: { params: Promise.resolve({ id, imageId }) },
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
    const post = postRequest({ url: "https://cdn.fabrielle.com/new.webp" });
    const patch = imageRequest("PATCH", "product-1", "image-1", { altText: "Updated" });
    const remove = imageRequest("DELETE");

    assert.equal((await dependencies.handlers.post(post.request, post.context)).status, status);
    assert.equal((await dependencies.handlers.patch(patch.request, patch.context)).status, status);
    assert.equal((await dependencies.handlers.delete(remove.request, remove.context)).status, status);
    assert.equal(dependencies.state.transactionCount, 0);
  }
});

test("validates product and image IDs", async () => {
  const dependencies = makeDependencies();
  const invalidProduct = postRequest({ url: "https://cdn.fabrielle.com/new.webp" }, " ");
  const invalidPatchProduct = imageRequest("PATCH", " ", "image-1", { altText: "Updated" });
  const invalidImage = imageRequest("PATCH", "product-1", " ", { altText: "Updated" });
  const invalidDelete = imageRequest("DELETE", "product-1", " ");

  assert.equal((await dependencies.handlers.post(invalidProduct.request, invalidProduct.context)).status, 400);
  assert.equal((await dependencies.handlers.patch(invalidPatchProduct.request, invalidPatchProduct.context)).status, 400);
  assert.equal((await dependencies.handlers.patch(invalidImage.request, invalidImage.context)).status, 400);
  assert.equal((await dependencies.handlers.delete(invalidDelete.request, invalidDelete.context)).status, 400);
  assert.equal(dependencies.state.transactionCount, 0);
});

test("returns 404 for missing products and images or images belonging to another product", async () => {
  const missingProduct = makeDependencies({ productIds: [] });
  const post = postRequest({ url: "https://cdn.fabrielle.com/new.webp" });
  assert.equal((await missingProduct.handlers.post(post.request, post.context)).status, 404);

  const missingImage = makeDependencies();
  const patch = imageRequest("PATCH", "product-1", "missing-image", { altText: "New" });
  const remove = imageRequest("DELETE", "product-1", "missing-image");
  assert.equal((await missingImage.handlers.patch(patch.request, patch.context)).status, 404);
  assert.equal((await missingImage.handlers.delete(remove.request, remove.context)).status, 404);

  const wrongProduct = makeDependencies({
    images: [{ ...existingImages[0]!, productId: "product-2" }],
  });
  const wrongPatch = imageRequest("PATCH", "product-1", "image-1", { altText: "Hijack" });
  const wrongDelete = imageRequest("DELETE", "product-1", "image-1");
  assert.equal((await wrongProduct.handlers.patch(wrongPatch.request, wrongPatch.context)).status, 404);
  assert.equal((await wrongProduct.handlers.delete(wrongDelete.request, wrongDelete.context)).status, 404);
  assert.equal(wrongProduct.state.images[0]?.altText, "Front");
  assert.equal(wrongProduct.state.deleteCount, 0);
});

test("creates a primary image and atomically switches the previous primary", async () => {
  const dependencies = makeDependencies();
  const request = postRequest({
    url: "https://cdn.fabrielle.com/detail.webp",
    altText: "Detail",
    sortOrder: 2,
    isPrimary: true,
  });

  const response = await dependencies.handlers.post(request.request, request.context);
  const payload = (await response.json()) as { image: Record<string, unknown> };
  const primaryImages = dependencies.state.images.filter((image) => image.isPrimary);

  assert.equal(response.status, 201);
  assert.equal(payload.image.url, "https://cdn.fabrielle.com/detail.webp");
  assert.equal("productId" in payload.image, false);
  assert.equal("product" in payload.image, false);
  assert.equal(primaryImages.length, 1);
  assert.equal(primaryImages[0]?.id, payload.image.id);
  assert.equal(dependencies.state.lastIsolationLevel, "Serializable");
});

test("rejects invalid image data", async () => {
  const dependencies = makeDependencies();
  const request = postRequest({ url: "ftp://cdn.fabrielle.com/image.webp" });

  const response = await dependencies.handlers.post(request.request, request.context);

  assert.equal(response.status, 400);
  assert.equal(dependencies.state.transactionCount, 0);
});

test("PATCH preserves omitted image fields", async () => {
  const dependencies = makeDependencies();
  const request = imageRequest("PATCH", "product-1", "image-1", {
    altText: "Front detail",
  });

  const response = await dependencies.handlers.patch(request.request, request.context);
  const payload = (await response.json()) as { image: ImageState };

  assert.equal(response.status, 200);
  assert.equal(payload.image.altText, "Front detail");
  assert.equal(payload.image.url, existingImages[0]?.url);
  assert.equal(payload.image.sortOrder, existingImages[0]?.sortOrder);
  assert.equal(payload.image.isPrimary, true);
});

test("switches primary status with PATCH and leaves exactly one primary", async () => {
  const dependencies = makeDependencies();
  const request = imageRequest("PATCH", "product-1", "image-2", {
    isPrimary: true,
  });

  const response = await dependencies.handlers.patch(request.request, request.context);
  const primaryImages = dependencies.state.images.filter((image) => image.isPrimary);

  assert.equal(response.status, 200);
  assert.equal(primaryImages.length, 1);
  assert.equal(primaryImages[0]?.id, "image-2");
  assert.equal(dependencies.state.lastIsolationLevel, "Serializable");
});

test("deleting the primary image promotes the lowest display-order remaining image", async () => {
  const dependencies = makeDependencies();
  const request = imageRequest("DELETE", "product-1", "image-1");

  const response = await dependencies.handlers.delete(request.request, request.context);
  const primaryImages = dependencies.state.images.filter((image) => image.isPrimary);

  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()) as { image: { id: string } }, {
    image: { id: "image-1" },
  });
  assert.equal(dependencies.state.images.length, 1);
  assert.equal(dependencies.state.images[0]?.id, "image-2");
  assert.equal(primaryImages.length, 1);
  assert.equal(primaryImages[0]?.id, "image-2");
});

test("deleting the only image succeeds without selecting a replacement", async () => {
  const dependencies = makeDependencies({ images: [existingImages[0]!] });
  const request = imageRequest("DELETE", "product-1", "image-1");

  const response = await dependencies.handlers.delete(request.request, request.context);

  assert.equal(response.status, 200);
  assert.deepEqual(dependencies.state.images, []);
  assert.equal(dependencies.state.updateManyCount, 0);
});
