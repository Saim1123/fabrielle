import assert from "node:assert/strict";
import test from "node:test";

import {
  createProductSubmitter,
  loadProductLookups,
  slugifyProductName,
  validateProductCreateForm,
  type ProductCreateFormValues,
} from "../lib/admin-product-form.mts";

const validValues: ProductCreateFormValues = {
  name: "Embroidered Lawn Suit",
  slug: "embroidered-lawn-suit",
  shortDescription: "Light embroidered lawn.",
  description: "A considered summer set.",
  price: "12500.50",
  compareAtPrice: "15000",
  status: "DRAFT",
  isFeatured: false,
  categoryId: "category-1",
  collectionIds: ["collection-1"],
  seoTitle: "Embroidered Lawn Suit",
  seoDescription: "A summer set by Fabrielle.",
};

function createdResponse() {
  return Response.json({ product: { id: "product-1", slug: "embroidered-lawn-suit" } }, { status: 201 });
}

test("generates a URL-friendly slug from a product name", () => {
  assert.equal(slugifyProductName("  Éid Edit — Lawn & Linen  "), "eid-edit-lawn-linen");
  assert.equal(slugifyProductName("---"), "");
});

test("validates a product form with the shared creation schema and supplies empty variants and images", () => {
  const result = validateProductCreateForm(validValues);

  assert.equal(result.success, true);
  if (!result.success) return;
  assert.deepEqual(result.data.variants, []);
  assert.deepEqual(result.data.images, []);
  assert.equal(result.data.price, 12500.5);
  assert.equal(result.data.compareAtPrice, 15000);
  assert.deepEqual(result.data.collectionIds, ["collection-1"]);
});

test("returns clear errors for missing required fields and invalid price values", () => {
  const missing = validateProductCreateForm({ ...validValues, name: "", slug: "", price: "" });
  assert.equal(missing.success, false);
  if (missing.success) return;
  assert.ok(missing.errors.name);
  assert.ok(missing.errors.slug);
  assert.ok(missing.errors.price);

  const negativePrice = validateProductCreateForm({ ...validValues, price: "-1" });
  assert.equal(negativePrice.success, false);
  if (!negativePrice.success) assert.ok(negativePrice.errors.price);

  const compareAt = validateProductCreateForm({ ...validValues, price: "15000", compareAtPrice: "15000" });
  assert.equal(compareAt.success, false);
  if (!compareAt.success) assert.ok(compareAt.errors.compareAtPrice);
});

test("loads category and collection choices using their paginated admin list APIs", async () => {
  const requests: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input), "http://localhost");
    requests.push(`${url.pathname}${url.search}`);
    const key = url.pathname.endsWith("/categories") ? "categories" : "collections";
    const page = Number(url.searchParams.get("page"));

    if (key === "categories") {
      return Response.json({
        categories: [{ id: `category-${page}`, name: `Category ${page}`, slug: `category-${page}` }],
        pagination: { page, limit: 100, total: 101, totalPages: 2, hasNextPage: page === 1, hasPreviousPage: page > 1 },
      });
    }

    return Response.json({
      collections: [{ id: "collection-1", name: "Eid Edit", slug: "eid-edit" }],
      pagination: { page, limit: 100, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    });
  };

  const result = await loadProductLookups(fetcher);

  assert.deepEqual(requests.sort(), [
    "/api/admin/categories?page=1&limit=100",
    "/api/admin/categories?page=2&limit=100",
    "/api/admin/collections?page=1&limit=100",
  ].sort());
  assert.equal(result.categories.status, "success");
  if (result.categories.status === "success") {
    assert.deepEqual(result.categories.options.map(({ id }) => id), ["category-1", "category-2"]);
  }
  assert.equal(result.collections.status, "success");
  if (result.collections.status === "success") {
    assert.deepEqual(result.collections.options.map(({ name }) => name), ["Eid Edit"]);
  }
});

test("keeps category and collection loading failures independent", async () => {
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname.endsWith("/categories")) return Response.json({ error: "database details" }, { status: 500 });
    return Response.json({
      collections: [],
      pagination: { page: 1, limit: 100, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false },
    });
  };

  const result = await loadProductLookups(fetcher);

  assert.deepEqual(result.categories, { status: "error", options: [] });
  assert.deepEqual(result.collections, { status: "success", options: [] });
});

test("sends a valid product to POST /api/admin/products and reads its created response", async () => {
  const valid = validateProductCreateForm(validValues);
  assert.equal(valid.success, true);
  if (!valid.success) return;

  const requests: Array<{ url: string; method: string | undefined; body: unknown }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    requests.push({ url: String(input), method: init?.method, body: JSON.parse(String(init?.body)) });
    return createdResponse();
  };

  const submitter = createProductSubmitter(fetcher);
  const promise = submitter.submit(valid.data);
  assert.ok(promise);
  const result = await promise;

  assert.deepEqual(result, { kind: "created", id: "product-1", slug: "embroidered-lawn-suit" });
  const request = requests[0];
  assert.ok(request);
  assert.equal(request.url, "/api/admin/products");
  assert.equal(request.method, "POST");
  assert.equal((request.body as Record<string, unknown>).status, "DRAFT");
});

test("prevents duplicate product submissions while the first request is pending", async () => {
  let callCount = 0;
  let resolveResponse: ((response: Response) => void) | undefined;
  const pendingResponse = new Promise<Response>((resolve) => {
    resolveResponse = resolve;
  });
  const fetcher: typeof fetch = async () => {
    callCount += 1;
    return pendingResponse;
  };
  const valid = validateProductCreateForm(validValues);
  assert.equal(valid.success, true);
  if (!valid.success) return;

  const submitter = createProductSubmitter(fetcher);
  const first = submitter.submit(valid.data);
  assert.ok(first);
  assert.equal(submitter.submit(valid.data), null);
  assert.equal(callCount, 1);

  resolveResponse?.(createdResponse());
  assert.deepEqual(await first, { kind: "created", id: "product-1", slug: "embroidered-lawn-suit" });
});

test("shows safe API errors and hides unexpected server details", async () => {
  const valid = validateProductCreateForm(validValues);
  assert.equal(valid.success, true);
  if (!valid.success) return;

  const duplicateFetcher: typeof fetch = async () =>
    Response.json({ error: "A product with this slug already exists." }, { status: 409 });
  const duplicate = createProductSubmitter(duplicateFetcher);
  assert.deepEqual(await duplicate.submit(valid.data), {
    kind: "error",
    message: "A product with this slug already exists.",
  });

  const failureFetcher: typeof fetch = async () =>
    Response.json({ error: "postgres://private-connection" }, { status: 500 });
  const failure = createProductSubmitter(failureFetcher);
  assert.deepEqual(await failure.submit(valid.data), {
    kind: "error",
    message: "We could not save this product. Please try again.",
  });
});
