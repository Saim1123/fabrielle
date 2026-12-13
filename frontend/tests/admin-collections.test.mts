import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "../app/generated/prisma/client";
import {
  createAdminCollectionDeleteHandler,
  createAdminCollectionListGetHandler,
  createAdminCollectionPatchHandler,
  createAdminCollectionPostHandler,
} from "../lib/admin-collection-handlers.mts";

type Collection = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type TestProduct = { id: string; collectionIds: string[] };
type TestState = { collections: Collection[]; products: TestProduct[] };
type Authorization =
  | { ok: true; user: { id: string; role: "ADMIN"; isActive: true } }
  | { ok: false; response: Response };
type TestOptions = {
  authorization?: Authorization;
  collections?: Collection[];
  products?: TestProduct[];
  createError?: unknown;
  deleteError?: unknown;
};

const makeCollection = (overrides: Partial<Collection> = {}): Collection => ({
  id: "collection-1",
  name: "Eid Edit",
  slug: "eid-edit",
  description: "Festive seasonal styles.",
  imageUrl: "https://cdn.fabrielle.com/collections/eid.webp",
  isActive: true,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  ...overrides,
});

const validCollection = {
  name: "Winter Edit",
  slug: "winter-edit",
  description: "Layered winter looks.",
  imageUrl: "https://cdn.fabrielle.com/collections/winter.webp",
  isActive: true,
};

function makeDependencies(options: TestOptions = {}) {
  const state: TestState = {
    collections: [...(options.collections ?? [makeCollection()])],
    products: [...(options.products ?? [])].map((product) => ({
      ...product,
      collectionIds: [...product.collectionIds],
    })),
  };
  let transactionCount = 0;
  let lastFindManyArgs: Record<string, unknown> | null = null;

  const productCount = (collectionId: string) =>
    state.products.filter((product) => product.collectionIds.includes(collectionId)).length;

  const withCount = (item: Collection) => ({
    ...item,
    _count: { products: productCount(item.id) },
  });

  const transaction = {
    collection: {
      findUnique: async ({ where }: { where: { id?: string; slug?: string } }) => {
        const found = state.collections.find((item) =>
          where.id !== undefined ? item.id === where.id : item.slug === where.slug,
        );
        return found ? { id: found.id } : null;
      },
      findMany: async (args: Record<string, unknown>) => {
        lastFindManyArgs = args;
        const where = args.where as {
          OR?: Array<Record<string, unknown>>;
          isActive?: boolean;
        };
        const filtered = state.collections.filter((item) => {
          if (where.isActive !== undefined && item.isActive !== where.isActive) return false;
          if (!where.OR) return true;
          const search = String(
            (where.OR[0]?.name as { contains?: string } | undefined)?.contains ?? "",
          ).toLowerCase();
          return item.name.toLowerCase().includes(search) || item.slug.includes(search);
        });
        return filtered
          .slice(Number(args.skip), Number(args.skip) + Number(args.take))
          .map(withCount);
      },
      count: async ({ where }: { where: { OR?: Array<Record<string, unknown>>; isActive?: boolean } }) =>
        state.collections.filter((item) => {
          if (where.isActive !== undefined && item.isActive !== where.isActive) return false;
          if (!where.OR) return true;
          const search = String(
            (where.OR[0]?.name as { contains?: string } | undefined)?.contains ?? "",
          ).toLowerCase();
          return item.name.toLowerCase().includes(search) || item.slug.includes(search);
        }).length,
      create: async ({ data }: { data: Collection }) => {
        if (options.createError) throw options.createError;
        if (state.collections.some((item) => item.slug === data.slug)) {
          throw { code: "P2002" };
        }
        const created = makeCollection({
          ...data,
          id: "collection-created",
        });
        state.collections.push(created);
        return withCount(created);
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<Collection> }) => {
        const found = state.collections.find((item) => item.id === where.id);
        if (!found) throw { code: "P2025" };
        if (data.slug && state.collections.some((item) => item.slug === data.slug && item.id !== where.id)) {
          throw { code: "P2002" };
        }
        Object.assign(found, data, { updatedAt: "2026-12-03T00:00:00.000Z" });
        return withCount(found);
      },
      deleteMany: async ({ where }: { where: { id: string } }) => {
        if (options.deleteError) throw options.deleteError;
        const index = state.collections.findIndex((item) => item.id === where.id);
        if (index < 0) return { count: 0 };
        state.collections.splice(index, 1);
        // A many-to-many collection deletion removes its join links, not products.
        for (const product of state.products) {
          product.collectionIds = product.collectionIds.filter((id) => id !== where.id);
        }
        return { count: 1 };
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
  const authorization = options.authorization ?? {
    ok: true as const,
    user: { id: "admin-1", role: "ADMIN" as const, isActive: true as const },
  };
  const dependencies = {
    requireAdmin: async () => authorization,
    prisma: prisma as unknown as Pick<PrismaClient, "$transaction">,
  };

  return {
    state,
    get transactionCount() { return transactionCount; },
    get lastFindManyArgs() { return lastFindManyArgs; },
    post: createAdminCollectionPostHandler(dependencies),
    list: createAdminCollectionListGetHandler(dependencies),
    patch: createAdminCollectionPatchHandler(dependencies),
    delete: createAdminCollectionDeleteHandler(dependencies),
  };
}

function jsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const collectionContext = (id: string) => ({ params: Promise.resolve({ id }) });

test("all collection operations require an administrator", async () => {
  const unauthorized = makeDependencies({
    authorization: {
      ok: false,
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    },
  });
  const responses = await Promise.all([
    unauthorized.post(jsonRequest("http://localhost/api/admin/collections", "POST", validCollection)),
    unauthorized.list(jsonRequest("http://localhost/api/admin/collections", "GET")),
    unauthorized.patch(jsonRequest("http://localhost/api/admin/collections/collection-1", "PATCH", { name: "Changed" }), collectionContext("collection-1")),
    unauthorized.delete(jsonRequest("http://localhost/api/admin/collections/collection-1", "DELETE"), collectionContext("collection-1")),
  ]);
  assert.deepEqual(responses.map((response) => response.status), [401, 401, 401, 401]);
  assert.equal(unauthorized.transactionCount, 0);

  const forbidden = makeDependencies({
    authorization: {
      ok: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    },
  });
  assert.equal(
    (await forbidden.list(jsonRequest("http://localhost/api/admin/collections", "GET"))).status,
    403,
  );
});

test("creates collections with intentional fields and zero product count", async () => {
  const dependencies = makeDependencies({ collections: [] });
  const response = await dependencies.post(
    jsonRequest("http://localhost/api/admin/collections", "POST", validCollection),
  );
  const payload = await response.json() as { collection: Record<string, unknown> };

  assert.equal(response.status, 201);
  assert.equal(payload.collection.slug, "winter-edit");
  assert.equal(payload.collection.productCount, 0);
  assert.equal("_count" in payload.collection, false);
});

test("rejects missing required fields and duplicate collection slugs", async () => {
  const dependencies = makeDependencies();
  assert.equal(
    (await dependencies.post(jsonRequest("http://localhost/api/admin/collections", "POST", { slug: "missing-name" }))).status,
    400,
  );
  assert.equal(
    (await dependencies.post(jsonRequest("http://localhost/api/admin/collections", "POST", { ...validCollection, slug: "eid-edit" }))).status,
    409,
  );
});

test("maps unique slug races to a safe conflict", async () => {
  const dependencies = makeDependencies({ collections: [], createError: { code: "P2002" } });
  const response = await dependencies.post(
    jsonRequest("http://localhost/api/admin/collections", "POST", validCollection),
  );
  const payload = await response.json() as { error: string };
  assert.equal(response.status, 409);
  assert.match(payload.error, /slug already exists/i);
  assert.equal(JSON.stringify(payload).includes("P2002"), false);
});

test("lists collections with pagination, name-or-slug search, and product counts", async () => {
  const dependencies = makeDependencies({
    collections: [
      makeCollection(),
      makeCollection({ id: "collection-2", name: "Winter Edit", slug: "winter-edit" }),
    ],
    products: [
      { id: "product-1", collectionIds: ["collection-1"] },
      { id: "product-2", collectionIds: ["collection-1", "collection-2"] },
      { id: "product-3", collectionIds: ["collection-2"] },
    ],
  });
  const response = await dependencies.list(
    jsonRequest("http://localhost/api/admin/collections?page=2&limit=1&search=edit", "GET"),
  );
  const payload = await response.json() as {
    collections: Array<Record<string, unknown>>;
    pagination: Record<string, unknown>;
  };

  assert.equal(response.status, 200);
  assert.equal(payload.collections.length, 1);
  assert.equal(payload.collections[0]?.productCount, 2);
  assert.deepEqual(payload.pagination, {
    page: 2,
    limit: 1,
    total: 2,
    totalPages: 2,
    hasNextPage: false,
    hasPreviousPage: true,
  });
  const query = dependencies.lastFindManyArgs as {
    where: { OR: unknown[] };
    skip: number;
    take: number;
    select: Record<string, unknown>;
  };
  assert.equal(query.skip, 1);
  assert.equal(query.take, 1);
  assert.equal(query.where.OR.length, 2);
  assert.ok("_count" in query.select);
});

test("rejects invalid and duplicate list query parameters", async () => {
  const dependencies = makeDependencies();
  for (const query of ["?page=0", "?limit=101", "?isActive=maybe", "?page=1&page=2", "?unknown=1"]) {
    assert.equal(
      (await dependencies.list(jsonRequest(`http://localhost/api/admin/collections${query}`, "GET"))).status,
      400,
      query,
    );
  }
});

test("applies partial collection updates and preserves omitted fields", async () => {
  const dependencies = makeDependencies();
  const response = await dependencies.patch(
    jsonRequest("http://localhost/api/admin/collections/collection-1", "PATCH", { name: "New Eid Edit" }),
    collectionContext("collection-1"),
  );
  const payload = await response.json() as { collection: Collection & { productCount: number } };

  assert.equal(response.status, 200);
  assert.equal(payload.collection.name, "New Eid Edit");
  assert.equal(payload.collection.slug, "eid-edit");
  assert.equal(payload.collection.imageUrl, makeCollection().imageUrl);
  assert.equal(payload.collection.productCount, 0);
});

test("rejects empty updates and duplicate slugs during update", async () => {
  const dependencies = makeDependencies({
    collections: [makeCollection(), makeCollection({ id: "collection-2", slug: "winter-edit" })],
  });
  assert.equal(
    (await dependencies.patch(jsonRequest("http://localhost/api/admin/collections/collection-1", "PATCH", {}), collectionContext("collection-1"))).status,
    400,
  );
  assert.equal(
    (await dependencies.patch(jsonRequest("http://localhost/api/admin/collections/collection-1", "PATCH", { slug: "winter-edit" }), collectionContext("collection-1"))).status,
    409,
  );
});

test("rejects invalid IDs and returns 404 for missing collections", async () => {
  const dependencies = makeDependencies();
  assert.equal(
    (await dependencies.patch(jsonRequest("http://localhost/api/admin/collections/", "PATCH", { name: "Changed" }), collectionContext(" "))).status,
    400,
  );
  assert.equal(
    (await dependencies.delete(jsonRequest("http://localhost/api/admin/collections/", "DELETE"), collectionContext(" "))).status,
    400,
  );
  assert.equal(
    (await dependencies.patch(jsonRequest("http://localhost/api/admin/collections/missing", "PATCH", { name: "Changed" }), collectionContext("missing"))).status,
    404,
  );
  assert.equal(
    (await dependencies.delete(jsonRequest("http://localhost/api/admin/collections/missing", "DELETE"), collectionContext("missing"))).status,
    404,
  );
});

test("deleting a collection removes only its join links and preserves products and other collections", async () => {
  const dependencies = makeDependencies({
    collections: [makeCollection(), makeCollection({ id: "collection-2", slug: "other-edit" })],
    products: [
      { id: "product-1", collectionIds: ["collection-1", "collection-2"] },
      { id: "product-2", collectionIds: ["collection-1"] },
    ],
  });
  const response = await dependencies.delete(
    jsonRequest("http://localhost/api/admin/collections/collection-1", "DELETE"),
    collectionContext("collection-1"),
  );
  const payload = await response.json() as { collection: { id: string; deleted: boolean } };

  assert.equal(response.status, 200);
  assert.deepEqual(payload.collection, { id: "collection-1", deleted: true });
  assert.deepEqual(dependencies.state.products, [
    { id: "product-1", collectionIds: ["collection-2"] },
    { id: "product-2", collectionIds: [] },
  ]);
  assert.deepEqual(dependencies.state.collections.map(({ id }) => id), ["collection-2"]);
});

test("returns conflict instead of exposing a database reference error", async () => {
  const dependencies = makeDependencies({ deleteError: { code: "P2003", meta: { field_name: "collectionId" } } });
  const response = await dependencies.delete(
    jsonRequest("http://localhost/api/admin/collections/collection-1", "DELETE"),
    collectionContext("collection-1"),
  );
  const payload = await response.json() as { error: string };

  assert.equal(response.status, 409);
  assert.equal(JSON.stringify(payload).includes("P2003"), false);
});
