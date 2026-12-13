import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "../app/generated/prisma/client";
import {
  createAdminCategoryDeleteHandler,
  createAdminCategoryListGetHandler,
  createAdminCategoryPatchHandler,
  createAdminCategoryPostHandler,
} from "../lib/admin-category-handlers.mts";

type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  productCount: number;
};

type Authorization =
  | { ok: true; user: { id: string; role: "ADMIN"; isActive: true } }
  | { ok: false; response: Response };

type TestOptions = {
  authorization?: Authorization;
  categories?: Category[];
  createError?: unknown;
};

const category = (overrides: Partial<Category> = {}): Category => ({
  id: "category-1",
  name: "Ready to Wear",
  slug: "ready-to-wear",
  description: "Contemporary Pakistani outfits.",
  imageUrl: "https://cdn.fabrielle.com/categories/ready-to-wear.webp",
  isActive: true,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  productCount: 2,
  ...overrides,
});

const validCategory = {
  name: "Formal Wear",
  slug: "formal-wear",
  description: "Formal Pakistani clothing.",
  imageUrl: "https://cdn.fabrielle.com/categories/formal.webp",
  isActive: true,
};

function makeDependencies(options: TestOptions = {}) {
  const categories = [...(options.categories ?? [category()])];
  let transactionCount = 0;
  let lastFindManyArgs: Record<string, unknown> | null = null;

  const transaction = {
    category: {
      findUnique: async ({ where, select }: { where: { id?: string; slug?: string }; select?: Record<string, unknown> }) => {
        const found = categories.find((item) =>
          where.id !== undefined ? item.id === where.id : item.slug === where.slug,
        );
        if (!found) return null;
        return select && "_count" in select
          ? { id: found.id, _count: { products: found.productCount } }
          : { id: found.id };
      },
      findMany: async (args: Record<string, unknown>) => {
        lastFindManyArgs = args;
        const where = args.where as { OR?: Array<Record<string, unknown>>; isActive?: boolean };
        const filtered = categories.filter((item) => {
          if (where.isActive !== undefined && item.isActive !== where.isActive) return false;
          if (!where.OR) return true;
          const search = String(
            (where.OR[0]?.name as { contains?: string } | undefined)?.contains ?? "",
          ).toLowerCase();
          return item.name.toLowerCase().includes(search) || item.slug.includes(search);
        });
        return filtered
          .slice(Number(args.skip), Number(args.skip) + Number(args.take))
          .map((item) => ({ ...item, _count: { products: item.productCount } }));
      },
      count: async ({ where }: { where: { OR?: Array<Record<string, unknown>>; isActive?: boolean } }) =>
        categories.filter((item) => {
          if (where.isActive !== undefined && item.isActive !== where.isActive) return false;
          if (!where.OR) return true;
          const search = String(
            (where.OR[0]?.name as { contains?: string } | undefined)?.contains ?? "",
          ).toLowerCase();
          return item.name.toLowerCase().includes(search) || item.slug.includes(search);
        }).length,
      create: async ({ data }: { data: Omit<Category, "id" | "createdAt" | "updatedAt" | "productCount"> }) => {
        if (options.createError) throw options.createError;
        if (categories.some((item) => item.slug === data.slug)) {
          throw { code: "P2002" };
        }
        const created = category({
          ...data,
          id: "category-created",
          productCount: 0,
        });
        categories.push(created);
        return { ...created, _count: { products: created.productCount } };
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<Category> }) => {
        const found = categories.find((item) => item.id === where.id);
        if (!found) throw { code: "P2025" };
        if (data.slug && categories.some((item) => item.slug === data.slug && item.id !== where.id)) {
          throw { code: "P2002" };
        }
        Object.assign(found, data, { updatedAt: "2026-12-03T00:00:00.000Z" });
        return { ...found, _count: { products: found.productCount } };
      },
      deleteMany: async ({ where }: { where: { id: string } }) => {
        const index = categories.findIndex((item) => item.id === where.id);
        if (index < 0 || categories[index]?.productCount) return { count: 0 };
        categories.splice(index, 1);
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
    categories,
    get transactionCount() { return transactionCount; },
    get lastFindManyArgs() { return lastFindManyArgs; },
    post: createAdminCategoryPostHandler(dependencies),
    list: createAdminCategoryListGetHandler(dependencies),
    patch: createAdminCategoryPatchHandler(dependencies),
    delete: createAdminCategoryDeleteHandler(dependencies),
  };
}

function jsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const categoryContext = (id: string) => ({ params: Promise.resolve({ id }) });

test("all category operations require an administrator", async () => {
  const forbidden = makeDependencies({
    authorization: {
      ok: false,
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    },
  });
  const calls = [
    forbidden.post(jsonRequest("http://localhost/api/admin/categories", "POST", validCategory)),
    forbidden.list(jsonRequest("http://localhost/api/admin/categories", "GET")),
    forbidden.patch(jsonRequest("http://localhost/api/admin/categories/category-1", "PATCH", { name: "Changed" }), categoryContext("category-1")),
    forbidden.delete(jsonRequest("http://localhost/api/admin/categories/category-1", "DELETE"), categoryContext("category-1")),
  ];
  const responses = await Promise.all(calls);
  assert.deepEqual(responses.map((response) => response.status), [401, 401, 401, 401]);
  assert.equal(forbidden.transactionCount, 0);

  const denied = makeDependencies({
    authorization: {
      ok: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    },
  });
  assert.equal((await denied.list(jsonRequest("http://localhost/api/admin/categories", "GET"))).status, 403);
});

test("creates a category with intentional fields and product count", async () => {
  const dependencies = makeDependencies({ categories: [] });
  const response = await dependencies.post(
    jsonRequest("http://localhost/api/admin/categories", "POST", validCategory),
  );
  const payload = (await response.json()) as { category: Record<string, unknown> };

  assert.equal(response.status, 201);
  assert.equal(payload.category.slug, "formal-wear");
  assert.equal(payload.category.productCount, 0);
  assert.equal("_count" in payload.category, false);
});

test("rejects missing fields and duplicate slugs on create", async () => {
  const dependencies = makeDependencies();
  assert.equal(
    (await dependencies.post(jsonRequest("http://localhost/api/admin/categories", "POST", { slug: "missing-name" }))).status,
    400,
  );
  assert.equal(
    (await dependencies.post(jsonRequest("http://localhost/api/admin/categories", "POST", { ...validCategory, slug: "ready-to-wear" }))).status,
    409,
  );
});

test("maps concurrent unique slug errors to a safe conflict", async () => {
  const dependencies = makeDependencies({ categories: [], createError: { code: "P2002", meta: { target: ["slug"] } } });
  const response = await dependencies.post(jsonRequest("http://localhost/api/admin/categories", "POST", validCategory));
  const payload = await response.json() as { error: string };
  assert.equal(response.status, 409);
  assert.match(payload.error, /slug already exists/i);
  assert.equal(JSON.stringify(payload).includes("P2002"), false);
});

test("lists categories with pagination, search, and product counts", async () => {
  const dependencies = makeDependencies({
    categories: [category(), category({ id: "category-2", name: "Formal Wear", slug: "formal-wear", productCount: 4 })],
  });
  const response = await dependencies.list(
    jsonRequest("http://localhost/api/admin/categories?page=2&limit=1&search=wear", "GET"),
  );
  const payload = await response.json() as {
    categories: Array<Record<string, unknown>>;
    pagination: Record<string, unknown>;
  };

  assert.equal(response.status, 200);
  assert.equal(payload.categories.length, 1);
  assert.equal(payload.categories[0]?.productCount, 4);
  assert.deepEqual(payload.pagination, {
    page: 2,
    limit: 1,
    total: 2,
    totalPages: 2,
    hasNextPage: false,
    hasPreviousPage: true,
  });
  const findManyArgs = dependencies.lastFindManyArgs as { where: { OR: unknown[] }; skip: number; take: number; select: Record<string, unknown> };
  assert.equal(findManyArgs.skip, 1);
  assert.equal(findManyArgs.take, 1);
  assert.equal(findManyArgs.where.OR.length, 2);
  assert.ok("_count" in findManyArgs.select);
});

test("rejects invalid and duplicate category query parameters", async () => {
  const dependencies = makeDependencies();
  for (const query of ["?page=0", "?limit=101", "?isActive=yes", "?page=1&page=2", "?unknown=1"]) {
    assert.equal(
      (await dependencies.list(jsonRequest(`http://localhost/api/admin/categories${query}`, "GET"))).status,
      400,
      query,
    );
  }
});

test("applies partial updates and preserves omitted category fields", async () => {
  const dependencies = makeDependencies();
  const response = await dependencies.patch(
    jsonRequest("http://localhost/api/admin/categories/category-1", "PATCH", { name: "New Ready to Wear" }),
    categoryContext("category-1"),
  );
  const payload = await response.json() as { category: Category };

  assert.equal(response.status, 200);
  assert.equal(payload.category.name, "New Ready to Wear");
  assert.equal(payload.category.slug, "ready-to-wear");
  assert.equal(payload.category.description, category().description);
  assert.equal(payload.category.productCount, 2);
});

test("rejects empty updates and conflicting slugs", async () => {
  const dependencies = makeDependencies({
    categories: [category(), category({ id: "category-2", name: "Formal", slug: "formal" })],
  });
  assert.equal(
    (await dependencies.patch(jsonRequest("http://localhost/api/admin/categories/category-1", "PATCH", {}), categoryContext("category-1"))).status,
    400,
  );
  assert.equal(
    (await dependencies.patch(jsonRequest("http://localhost/api/admin/categories/category-1", "PATCH", { slug: "formal" }), categoryContext("category-1"))).status,
    409,
  );
});

test("rejects invalid and missing category IDs for update and delete", async () => {
  const dependencies = makeDependencies();
  const patchBody = { name: "Updated" };
  assert.equal((await dependencies.patch(jsonRequest("http://localhost/api/admin/categories/", "PATCH", patchBody), categoryContext(" "))).status, 400);
  assert.equal((await dependencies.delete(jsonRequest("http://localhost/api/admin/categories/", "DELETE"), categoryContext(" "))).status, 400);
  assert.equal((await dependencies.patch(jsonRequest("http://localhost/api/admin/categories/missing", "PATCH", patchBody), categoryContext("missing"))).status, 404);
  assert.equal((await dependencies.delete(jsonRequest("http://localhost/api/admin/categories/missing", "DELETE"), categoryContext("missing"))).status, 404);
});

test("blocks deletion when products reference the category", async () => {
  const dependencies = makeDependencies({ categories: [category({ productCount: 1 })] });
  const response = await dependencies.delete(
    jsonRequest("http://localhost/api/admin/categories/category-1", "DELETE"),
    categoryContext("category-1"),
  );
  assert.equal(response.status, 409);
  assert.equal(dependencies.categories.length, 1);
});

test("deletes an unreferenced category without touching products", async () => {
  const dependencies = makeDependencies({ categories: [category({ productCount: 0 })] });
  const response = await dependencies.delete(
    jsonRequest("http://localhost/api/admin/categories/category-1", "DELETE"),
    categoryContext("category-1"),
  );
  const payload = await response.json() as { category: { id: string; deleted: boolean } };

  assert.equal(response.status, 200);
  assert.deepEqual(payload.category, { id: "category-1", deleted: true });
  assert.equal(dependencies.categories.length, 0);
});
