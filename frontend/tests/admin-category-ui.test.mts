import assert from "node:assert/strict";
import test from "node:test";

import {
  buildAdminCategoryListUrl,
  buildCategoryUpdatePayload,
  createAdminCategoryApi,
  getCategoryListViewState,
  loadAdminCategories,
  parseAdminCategoryListResponse,
  slugifyCategoryName,
  toCategoryFormValues,
  validateCategoryForm,
  type AdminCategory,
  type CategoryFormValues,
} from "../lib/admin-category-ui.mts";
import type { UpdateCategoryInput } from "../lib/schemas/category.mts";

const category: AdminCategory = {
  id: "category-1",
  name: "Ready to Wear",
  slug: "ready-to-wear",
  description: "Contemporary Pakistani outfits.",
  imageUrl: "https://cdn.fabrielle.com/categories/ready.webp",
  isActive: true,
  productCount: 3,
};

const categoryResponse = {
  category: { ...category, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-02T00:00:00.000Z" },
};

const validValues: CategoryFormValues = {
  name: "Formal Wear",
  slug: "formal-wear",
  description: "Formal Pakistani clothing.",
  imageUrl: "https://cdn.fabrielle.com/categories/formal.webp",
  isActive: true,
};

test("builds category listing URLs with search, pagination, and active status filters", () => {
  assert.equal(
    buildAdminCategoryListUrl({ page: 2, limit: 10, search: "  formal  ", status: "INACTIVE" }),
    "/api/admin/categories?page=2&limit=10&search=formal&isActive=false",
  );
  assert.equal(
    buildAdminCategoryListUrl({ page: 1, limit: 20, search: "", status: "ALL" }),
    "/api/admin/categories?page=1&limit=20",
  );
});

test("parses the real category-list and pagination response contract including product counts", () => {
  const response = {
    categories: [category],
    pagination: {
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  };
  assert.deepEqual(parseAdminCategoryListResponse(response), response);
  assert.equal(parseAdminCategoryListResponse({ categories: [], pagination: {} }), null);
});

test("loads categories and sends the search and pagination query to the API", async () => {
  let requestedUrl = "";
  const fetcher: typeof fetch = async (input) => {
    requestedUrl = String(input);
    return Response.json({
      categories: [category],
      pagination: { page: 2, limit: 10, total: 11, totalPages: 2, hasNextPage: false, hasPreviousPage: true },
    });
  };
  const result = await loadAdminCategories({ page: 2, limit: 10, search: "formal", status: "ACTIVE" }, fetcher);
  assert.equal(requestedUrl, "/api/admin/categories?page=2&limit=10&search=formal&isActive=true");
  assert.equal(result.kind, "loaded");
  if (result.kind === "loaded") {
    assert.equal(result.data.categories[0]?.productCount, 3);
    assert.equal(result.data.pagination.page, 2);
  }
});

test("selects loading, empty, no-results, and API error states", async () => {
  assert.equal(getCategoryListViewState({ loading: true, error: null, total: 0, search: "", status: "ALL" }), "loading");
  assert.equal(getCategoryListViewState({ loading: false, error: null, total: 0, search: "", status: "ALL" }), "empty");
  assert.equal(getCategoryListViewState({ loading: false, error: null, total: 0, search: "formal", status: "ALL" }), "no-results");
  const error = await loadAdminCategories({ page: 1, limit: 20, search: "", status: "ALL" }, async () =>
    Response.json({ error: "database private details" }, { status: 500 }),
  );
  assert.deepEqual(error, { kind: "error", message: "Unable to load categories. Please try again." });
  assert.equal(getCategoryListViewState({ loading: false, error: error.kind === "error" ? error.message : null, total: 0, search: "", status: "ALL" }), "error");
});

test("generates editable URL-friendly slugs and validates fields with the shared category schemas", () => {
  assert.equal(slugifyCategoryName("  Éid Edit — Ready to Wear  "), "eid-edit-ready-to-wear");
  assert.deepEqual(toCategoryFormValues(), { name: "", slug: "", description: "", imageUrl: "", isActive: true });

  const valid = validateCategoryForm(validValues, "create");
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.name, "Formal Wear");
    assert.equal(valid.data.imageUrl, validValues.imageUrl);
  }

  for (const invalid of [
    { ...validValues, name: "" },
    { ...validValues, slug: "Formal Wear" },
    { ...validValues, imageUrl: "ftp://cdn.fabrielle.com/image.jpg" },
  ]) {
    assert.equal(validateCategoryForm(invalid, "create").success, false);
  }
});

test("builds a partial edit payload and leaves unchanged category fields out", () => {
  const values = toCategoryFormValues(category);
  const unchanged = validateCategoryForm(values, "update");
  assert.equal(unchanged.success, true);
  if (unchanged.success) assert.equal(buildCategoryUpdatePayload(category, unchanged.data as UpdateCategoryInput), null);

  const changed = validateCategoryForm({ ...values, name: "Everyday Wear", isActive: false }, "update");
  assert.equal(changed.success, true);
  if (changed.success) {
    assert.deepEqual(buildCategoryUpdatePayload(category, changed.data as UpdateCategoryInput), {
      name: "Everyday Wear",
      isActive: false,
    });
  }
});

test("creates and edits categories with the current POST and PATCH contracts", async () => {
  const requests: Array<{ url: string; method: string | undefined; body: unknown }> = [];
  const api = createAdminCategoryApi(async (input, init) => {
    requests.push({ url: String(input), method: init?.method, body: JSON.parse(String(init?.body)) });
    return Response.json(categoryResponse, { status: init?.method === "POST" ? 201 : 200 });
  });

  const createResponse = await api.create({
    name: "Formal Wear",
    slug: "formal-wear",
    description: "Formal Pakistani clothing.",
    imageUrl: null,
    isActive: true,
  });
  assert.ok(createResponse);
  assert.equal(createResponse.kind, "success");

  const updateResponse = await api.update("category-1", { name: "Updated Name" });
  assert.ok(updateResponse);
  assert.equal(updateResponse.kind, "success");
  assert.deepEqual(requests, [
    {
      url: "/api/admin/categories",
      method: "POST",
      body: { name: "Formal Wear", slug: "formal-wear", description: "Formal Pakistani clothing.", imageUrl: null, isActive: true },
    },
    {
      url: "/api/admin/categories/category-1",
      method: "PATCH",
      body: { name: "Updated Name" },
    },
  ]);
});

test("requires confirmation before category deletion and explains product-reference conflicts", async () => {
  let calls = 0;
  const api = createAdminCategoryApi(async (_input, init) => {
    calls += 1;
    assert.equal(init?.method, "DELETE");
    return Response.json({ error: "Cannot delete a category that has products." }, { status: 409 });
  });

  assert.deepEqual(api.delete("category-1", () => false), { kind: "cancelled" });
  assert.equal(calls, 0);
  const pending = api.delete("category-1", () => true);
  assert.ok(pending && "then" in pending);
  assert.deepEqual(await pending, {
    kind: "error",
    message: "This category has products assigned to it. Reassign or remove those product references before deleting the category.",
  });
  assert.equal(calls, 1);
});

test("confirms successful deletion and prevents duplicate create submissions", async () => {
  const deletion = createAdminCategoryApi(async (_input, init) => {
    assert.equal(init?.method, "DELETE");
    return Response.json({ category: { id: "category-1", deleted: true } });
  });
  assert.deepEqual(await deletion.delete("category-1", () => true), { kind: "deleted", id: "category-1" });

  let calls = 0;
  let resolveResponse: ((response: Response) => void) | undefined;
  const responsePromise = new Promise<Response>((resolve) => { resolveResponse = resolve; });
  const api = createAdminCategoryApi(async () => {
    calls += 1;
    return responsePromise;
  });
  const first = api.create({ name: "Formal Wear", slug: "formal-wear", description: null, imageUrl: null, isActive: true });
  assert.ok(first);
  assert.equal(api.create({ name: "Another", slug: "another", description: null, imageUrl: null, isActive: true }), null);
  assert.equal(calls, 1);
  resolveResponse?.(Response.json(categoryResponse, { status: 201 }));
  assert.equal((await first).kind, "success");
});

test("maps duplicate slugs and unexpected service details to safe messages", async () => {
  const duplicate = createAdminCategoryApi(async () =>
    Response.json({ error: "A category with this slug already exists." }, { status: 409 }),
  );
  assert.deepEqual(await duplicate.create({ name: "Formal", slug: "formal", description: null, imageUrl: null, isActive: true }), {
    kind: "error",
    message: "A category with this slug already exists.",
  });

  const failed = createAdminCategoryApi(async () => Response.json({ error: "postgres://secret" }, { status: 500 }));
  assert.deepEqual(await failed.update("category-1", { name: "Changed" }), {
    kind: "error",
    message: "Unable to update category. Please try again.",
  });
});
