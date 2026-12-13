import assert from "node:assert/strict";
import test from "node:test";

import type { PrismaClient } from "../app/generated/prisma/client";
import { createAdminProductListGetHandler } from "../lib/admin-product-list-handler.mts";

type ListedProduct = Record<string, unknown>;

type TestState = {
  transactionCount: number;
  findManyCalls: number;
  countCalls: number;
  findManyArgs: Record<string, unknown> | null;
  countWhere: unknown;
};

type TestOptions = {
  authorization?:
    | { ok: true; user: { id: string; role: "ADMIN"; isActive: true } }
    | { ok: false; response: Response };
  products?: ListedProduct[];
  total?: number;
};

const listedProduct: ListedProduct = {
  id: "product-1",
  name: "Embroidered Lawn Suit",
  slug: "embroidered-lawn-suit",
  shortDescription: "A light embroidered lawn suit.",
  price: 125.5,
  compareAtPrice: 150,
  status: "ACTIVE",
  isFeatured: true,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  images: [
    { url: "https://cdn.fabrielle.com/suit.webp", altText: "Suit" },
  ],
  category: { id: "category-1", name: "Ready to Wear", slug: "ready-to-wear" },
  collections: [{ id: "collection-1", name: "Eid Edit", slug: "eid-edit" }],
  _count: { variants: 3 },
};

function makeDependencies(options: TestOptions = {}) {
  const state: TestState = {
    transactionCount: 0,
    findManyCalls: 0,
    countCalls: 0,
    findManyArgs: null,
    countWhere: null,
  };

  const transaction = {
    product: {
      findMany: async (args: Record<string, unknown>) => {
        state.findManyCalls += 1;
        state.findManyArgs = args;
        return options.products ?? [listedProduct];
      },
      count: async ({ where }: { where: unknown }) => {
        state.countCalls += 1;
        state.countWhere = where;
        return options.total ?? 1;
      },
    },
  };

  const prisma = {
    $transaction: async <T,>(
      operation: (transactionClient: typeof transaction) => Promise<T>,
    ): Promise<T> => {
      state.transactionCount += 1;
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
    handler: createAdminProductListGetHandler({
      requireAdmin: async () => authorization,
      prisma: prisma as unknown as Pick<PrismaClient, "$transaction">,
    }),
  };
}

function getRequest(query = ""): Request {
  return new Request(`http://localhost/api/admin/products${query}`, {
    method: "GET",
  });
}

function findManyArgs(state: TestState) {
  assert.ok(state.findManyArgs);
  return state.findManyArgs as {
    where: Record<string, unknown>;
    orderBy: Record<string, unknown>[];
    skip: number;
    take: number;
    select: Record<string, unknown>;
  };
}

test("rejects unauthenticated requests", async () => {
  const { handler, state } = makeDependencies({
    authorization: {
      ok: false,
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    },
  });

  const response = await handler(getRequest());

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

  const response = await handler(getRequest());

  assert.equal(response.status, 403);
  assert.equal(state.transactionCount, 0);
});

test("uses default pagination and returns primary image, category, collections, and variant count", async () => {
  const { handler, state } = makeDependencies({ total: 43 });

  const response = await handler(getRequest());
  const payload = (await response.json()) as {
    products: Array<Record<string, unknown>>;
    pagination: Record<string, unknown>;
  };
  const query = findManyArgs(state);

  assert.equal(response.status, 200);
  assert.equal(query.skip, 0);
  assert.equal(query.take, 20);
  assert.deepEqual(query.orderBy, [{ createdAt: "desc" }, { id: "asc" }]);
  assert.deepEqual(payload.pagination, {
    page: 1,
    limit: 20,
    total: 43,
    totalPages: 3,
    hasNextPage: true,
    hasPreviousPage: false,
  });
  assert.deepEqual(payload.products[0]?.primaryImage, {
    url: "https://cdn.fabrielle.com/suit.webp",
    altText: "Suit",
  });
  assert.deepEqual(payload.products[0]?.category, listedProduct.category);
  assert.deepEqual(payload.products[0]?.collections, listedProduct.collections);
  assert.equal(payload.products[0]?.variantCount, 3);
  assert.equal("_count" in (payload.products[0] ?? {}), false);
});

test("applies custom page and limit values", async () => {
  const { handler, state } = makeDependencies({ total: 11 });

  const response = await handler(getRequest("?page=3&limit=5"));
  const payload = (await response.json()) as {
    pagination: { page: number; limit: number; totalPages: number };
  };

  assert.equal(response.status, 200);
  assert.equal(findManyArgs(state).skip, 10);
  assert.equal(findManyArgs(state).take, 5);
  assert.deepEqual(payload.pagination, {
    page: 3,
    limit: 5,
    total: 11,
    totalPages: 3,
    hasNextPage: false,
    hasPreviousPage: true,
  });
});

test("searches product name and slug case insensitively", async () => {
  const { handler, state } = makeDependencies();

  const response = await handler(getRequest("?search=Eid%20Suit"));
  const where = findManyArgs(state).where;

  assert.equal(response.status, 200);
  assert.deepEqual(where.OR, [
    { name: { contains: "Eid Suit", mode: "insensitive" } },
    { slug: { contains: "Eid Suit", mode: "insensitive" } },
  ]);
  assert.deepEqual(where, state.countWhere);
});

test("filters by status and category", async () => {
  const { handler, state } = makeDependencies();

  const response = await handler(
    getRequest("?status=ACTIVE&categoryId=category-7"),
  );

  assert.equal(response.status, 200);
  assert.deepEqual(findManyArgs(state).where, {
    status: "ACTIVE",
    categoryId: "category-7",
  });
  assert.deepEqual(findManyArgs(state).where, state.countWhere);
});

test("filters by collection and explicit false featured status", async () => {
  const { handler, state } = makeDependencies();

  const response = await handler(
    getRequest("?collectionId=collection-9&featured=false"),
  );

  assert.equal(response.status, 200);
  assert.deepEqual(findManyArgs(state).where, {
    collections: { some: { id: "collection-9" } },
    isFeatured: false,
  });
});

test("sorts by supported fields and directions", async () => {
  const { handler, state } = makeDependencies();

  const response = await handler(getRequest("?sortBy=price&sortOrder=asc"));

  assert.equal(response.status, 200);
  assert.deepEqual(findManyArgs(state).orderBy, [
    { price: "asc" },
    { id: "asc" },
  ]);
});

test("rejects invalid pagination, status, and sorting values", async () => {
  for (const query of [
    "?page=0",
    "?page=1.5",
    "?limit=101",
    "?status=AVAILABLE",
    "?sortBy=featured",
    "?sortOrder=up",
    "?featured=yes",
    "?status=ACTIVE&status=DRAFT",
    "?unexpected=value",
  ]) {
    const { handler, state } = makeDependencies();
    const response = await handler(getRequest(query));

    assert.equal(response.status, 400, `expected ${query} to be rejected`);
    assert.equal(state.transactionCount, 0);
  }
});

test("returns an empty page with zero matching products", async () => {
  const { handler } = makeDependencies({ products: [], total: 0 });

  const response = await handler(getRequest());
  const payload = (await response.json()) as {
    products: unknown[];
    pagination: Record<string, unknown>;
  };

  assert.equal(response.status, 200);
  assert.deepEqual(payload.products, []);
  assert.deepEqual(payload.pagination, {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  });
});
