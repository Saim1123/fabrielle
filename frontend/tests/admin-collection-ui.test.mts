import assert from "node:assert/strict";
import test from "node:test";

import {
  buildAdminCollectionListUrl,
  buildCollectionUpdatePayload,
  createAdminCollectionApi,
  getCollectionListViewState,
  loadAdminCollections,
  parseAdminCollectionListResponse,
  slugifyCollectionName,
  toCollectionFormValues,
  validateCollectionForm,
  type AdminCollection,
  type CollectionFormValues,
} from "../lib/admin-collection-ui.mts";
import type { UpdateCollectionInput } from "../lib/schemas/collection.mts";

const collection: AdminCollection = {
  id: "collection-1",
  name: "Eid Edit",
  slug: "eid-edit",
  description: "Festive seasonal styles.",
  imageUrl: "https://cdn.fabrielle.com/collections/eid.webp",
  isActive: true,
  productCount: 3,
};

const collectionResponse = {
  collection: { ...collection, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-02T00:00:00.000Z" },
};

const validValues: CollectionFormValues = {
  name: "Winter Edit",
  slug: "winter-edit",
  description: "Layered winter looks.",
  imageUrl: "https://cdn.fabrielle.com/collections/winter.webp",
  isActive: true,
};

test("builds collection listing URLs with pagination, search, and supported active status filters", () => {
  assert.equal(
    buildAdminCollectionListUrl({ page: 2, limit: 10, search: "  winter  ", status: "INACTIVE" }),
    "/api/admin/collections?page=2&limit=10&search=winter&isActive=false",
  );
  assert.equal(
    buildAdminCollectionListUrl({ page: 1, limit: 20, search: "", status: "ALL" }),
    "/api/admin/collections?page=1&limit=20",
  );
});

test("parses the collection list and pagination response including product counts and image URLs", () => {
  const response = {
    collections: [collection],
    pagination: { page: 1, limit: 20, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
  };
  assert.deepEqual(parseAdminCollectionListResponse(response), response);
  assert.equal(parseAdminCollectionListResponse({ collections: [], pagination: {} }), null);
});

test("loads collections from the existing search and pagination endpoint contract", async () => {
  let requestedUrl = "";
  const result = await loadAdminCollections(
    { page: 2, limit: 10, search: "eid", status: "ACTIVE" },
    async (input) => {
      requestedUrl = String(input);
      return Response.json({
        collections: [collection],
        pagination: { page: 2, limit: 10, total: 11, totalPages: 2, hasNextPage: false, hasPreviousPage: true },
      });
    },
  );
  assert.equal(requestedUrl, "/api/admin/collections?page=2&limit=10&search=eid&isActive=true");
  assert.equal(result.kind, "loaded");
  if (result.kind === "loaded") {
    assert.equal(result.data.collections[0]?.productCount, 3);
    assert.equal(result.data.pagination.page, 2);
  }
});

test("selects loading, empty, no-results, and error states", async () => {
  assert.equal(getCollectionListViewState({ loading: true, error: null, total: 0, search: "", status: "ALL" }), "loading");
  assert.equal(getCollectionListViewState({ loading: false, error: null, total: 0, search: "", status: "ALL" }), "empty");
  assert.equal(getCollectionListViewState({ loading: false, error: null, total: 0, search: "eid", status: "ALL" }), "no-results");
  const result = await loadAdminCollections({ page: 1, limit: 20, search: "", status: "ALL" }, async () =>
    Response.json({ error: "private database details" }, { status: 500 }),
  );
  assert.deepEqual(result, { kind: "error", message: "Unable to load collections. Please try again." });
  assert.equal(getCollectionListViewState({ loading: false, error: result.kind === "error" ? result.message : null, total: 0, search: "", status: "ALL" }), "error");
});

test("generates editable collection slugs and validates with the shared collection schemas", () => {
  assert.equal(slugifyCollectionName("  Éid Edit — Summer Stories  "), "eid-edit-summer-stories");
  assert.deepEqual(toCollectionFormValues(), { name: "", slug: "", description: "", imageUrl: "", isActive: true });

  const valid = validateCollectionForm(validValues, "create");
  assert.equal(valid.success, true);
  if (valid.success) assert.equal(valid.data.imageUrl, validValues.imageUrl);

  for (const invalid of [
    { ...validValues, name: "" },
    { ...validValues, slug: "Winter Edit" },
    { ...validValues, imageUrl: "ftp://cdn.fabrielle.com/winter.webp" },
  ]) {
    assert.equal(validateCollectionForm(invalid, "create").success, false);
  }
});

test("builds partial update payloads and omits fields that have not changed", () => {
  const values = toCollectionFormValues(collection);
  const unchanged = validateCollectionForm(values, "update");
  assert.equal(unchanged.success, true);
  if (unchanged.success) assert.equal(buildCollectionUpdatePayload(collection, unchanged.data as UpdateCollectionInput), null);

  const changed = validateCollectionForm({ ...values, name: "Eid Story", isActive: false }, "update");
  assert.equal(changed.success, true);
  if (changed.success) {
    assert.deepEqual(buildCollectionUpdatePayload(collection, changed.data as UpdateCollectionInput), {
      name: "Eid Story",
      isActive: false,
    });
  }
});

test("creates and edits with the existing POST and PATCH request/response structures", async () => {
  const requests: Array<{ url: string; method: string | undefined; body: unknown }> = [];
  const api = createAdminCollectionApi(async (input, init) => {
    requests.push({ url: String(input), method: init?.method, body: JSON.parse(String(init?.body)) });
    return Response.json(collectionResponse, { status: init?.method === "POST" ? 201 : 200 });
  });

  const created = await api.create({
    name: "Winter Edit",
    slug: "winter-edit",
    description: "Layered winter looks.",
    imageUrl: null,
    isActive: true,
  });
  assert.ok(created);
  assert.equal(created.kind, "success");

  const updated = await api.update("collection-1", { name: "Eid Story" });
  assert.ok(updated);
  assert.equal(updated.kind, "success");
  assert.deepEqual(requests, [
    {
      url: "/api/admin/collections",
      method: "POST",
      body: { name: "Winter Edit", slug: "winter-edit", description: "Layered winter looks.", imageUrl: null, isActive: true },
    },
    {
      url: "/api/admin/collections/collection-1",
      method: "PATCH",
      body: { name: "Eid Story" },
    },
  ]);
});

test("requires delete confirmation and maps referenced relationship conflicts safely", async () => {
  let calls = 0;
  const api = createAdminCollectionApi(async (_input, init) => {
    calls += 1;
    assert.equal(init?.method, "DELETE");
    return Response.json({ error: "Collection is still referenced and cannot be deleted." }, { status: 409 });
  });

  assert.deepEqual(api.delete("collection-1", () => false), { kind: "cancelled" });
  assert.equal(calls, 0);
  const pending = api.delete("collection-1", () => true);
  assert.ok(pending && "then" in pending);
  assert.deepEqual(await pending, {
    kind: "error",
    message: "This collection could not be removed because a relationship is still in use. Its products were not deleted.",
  });
  assert.equal(calls, 1);
});

test("confirms successful deletion and prevents repeated collection submissions", async () => {
  const api = createAdminCollectionApi(async (_input, init) => {
    assert.equal(init?.method, "DELETE");
    return Response.json({ collection: { id: "collection-1", deleted: true } });
  });
  assert.deepEqual(await api.delete("collection-1", () => true), { kind: "deleted", id: "collection-1" });

  let calls = 0;
  let resolveResponse: ((response: Response) => void) | undefined;
  const responsePromise = new Promise<Response>((resolve) => { resolveResponse = resolve; });
  const createApi = createAdminCollectionApi(async () => {
    calls += 1;
    return responsePromise;
  });
  const first = createApi.create({ name: "Winter Edit", slug: "winter-edit", description: null, imageUrl: null, isActive: true });
  assert.ok(first);
  assert.equal(createApi.create({ name: "Another", slug: "another", description: null, imageUrl: null, isActive: true }), null);
  assert.equal(calls, 1);
  resolveResponse?.(Response.json(collectionResponse, { status: 201 }));
  assert.equal((await first).kind, "success");
});

test("maps duplicate slugs and unexpected service errors to safe messages", async () => {
  const duplicate = createAdminCollectionApi(async () =>
    Response.json({ error: "A collection with this slug already exists." }, { status: 409 }),
  );
  assert.deepEqual(await duplicate.create({ name: "Winter", slug: "winter", description: null, imageUrl: null, isActive: true }), {
    kind: "error",
    message: "A collection with this slug already exists.",
  });

  const failure = createAdminCollectionApi(async () => Response.json({ error: "database secret" }, { status: 500 }));
  assert.deepEqual(await failure.update("collection-1", { name: "Updated" }), {
    kind: "error",
    message: "Unable to update collection. Please try again.",
  });
});
