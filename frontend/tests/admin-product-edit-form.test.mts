import assert from "node:assert/strict";
import test from "node:test";

import {
  buildProductEditPayload,
  createProductEditSubmitter,
  isProductEditRecord,
  toProductEditFormValues,
  validateProductEditForm,
  type ProductEditRecord,
} from "../lib/admin-product-edit-form.mts";
import type { ProductEditFormValues } from "../lib/admin-product-edit-form.mts";

const product: ProductEditRecord = {
  id: "product-1",
  name: "Summer Lawn Suit",
  slug: "summer-lawn-suit",
  description: "A considered summer set.",
  shortDescription: "Embroidered lawn.",
  price: "15000.00",
  compareAtPrice: "18000.00",
  status: "ACTIVE",
  isFeatured: true,
  seoTitle: "Summer Lawn Suit",
  seoDescription: "A summer collection by Fabrielle.",
  categoryId: "category-1",
  category: { id: "category-1", name: "Summer Lawn", slug: "summer-lawn" },
  collections: [{ id: "collection-1", name: "Summer Edit", slug: "summer-edit" }],
};

const validValues: ProductEditFormValues = {
  name: product.name,
  slug: product.slug,
  description: product.description ?? "",
  shortDescription: product.shortDescription ?? "",
  price: String(product.price),
  compareAtPrice: String(product.compareAtPrice),
  status: product.status,
  isFeatured: product.isFeatured,
  categoryId: product.categoryId ?? "",
  collectionIds: ["collection-1"],
  seoTitle: product.seoTitle ?? "",
  seoDescription: product.seoDescription ?? "",
};

test("maps the existing detail response into populated editable form fields", () => {
  assert.equal(isProductEditRecord(product), true);
  assert.deepEqual(toProductEditFormValues(product), validValues);
});

test("validates edited values with shared schemas including price comparison", () => {
  const valid = validateProductEditForm({ ...validValues, name: "  Summer Lawn Set  " });
  assert.equal(valid.success, true);
  if (valid.success) assert.equal(valid.data.name, "Summer Lawn Set");

  const negative = validateProductEditForm({ ...validValues, price: "-1" });
  assert.equal(negative.success, false);
  if (!negative.success) assert.ok(negative.errors.price);

  const invalidComparison = validateProductEditForm({ ...validValues, price: "19000", compareAtPrice: "18000" });
  assert.equal(invalidComparison.success, false);
  if (!invalidComparison.success) assert.ok(invalidComparison.errors.compareAtPrice);

  const invalidSlug = validateProductEditForm({ ...validValues, slug: "Summer Lawn" });
  assert.equal(invalidSlug.success, false);
  if (!invalidSlug.success) assert.ok(invalidSlug.errors.slug);

  const duplicateCollections = validateProductEditForm({ ...validValues, collectionIds: ["collection-1", "collection-1"] });
  assert.equal(duplicateCollections.success, false);
  if (!duplicateCollections.success) assert.ok(duplicateCollections.errors.collectionIds);
});

test("builds an empty patch for unchanged fields and sends only changed scalars", () => {
  const unchanged = validateProductEditForm(validValues);
  assert.equal(unchanged.success, true);
  if (unchanged.success) assert.equal(buildProductEditPayload(product, unchanged.data), null);

  const changed = validateProductEditForm({ ...validValues, name: "Summer Lawn Set" });
  assert.equal(changed.success, true);
  if (!changed.success) return;
  assert.deepEqual(buildProductEditPayload(product, changed.data), { name: "Summer Lawn Set" });
});

test("includes category and collection relationship changes while retaining all selected IDs", () => {
  const changed = validateProductEditForm({
    ...validValues,
    categoryId: "category-2",
    collectionIds: ["collection-2", "collection-3"],
  });
  assert.equal(changed.success, true);
  if (!changed.success) return;
  assert.deepEqual(buildProductEditPayload(product, changed.data), {
    categoryId: "category-2",
    collectionIds: ["collection-2", "collection-3"],
  });
});

test("PATCH submits only changed product fields and leaves variant and image data out", async () => {
  const requests: Array<{ url: string; method: string | undefined; body: unknown }> = [];
  const submitter = createProductEditSubmitter(async (input, init) => {
    requests.push({
      url: String(input),
      method: init?.method,
      body: JSON.parse(String(init?.body)),
    });
    return Response.json({ product });
  });

  const response = await submitter.submit("product-1", { shortDescription: "New description" });
  assert.ok(response);
  assert.deepEqual(requests[0], {
    url: "/api/admin/products/product-1",
    method: "PATCH",
    body: { shortDescription: "New description" },
  });
  assert.equal(response.kind, "updated");
});

test("maps slug conflicts and unexpected API failures to safe messages", async () => {
  const conflict = createProductEditSubmitter(async () =>
    Response.json({ error: "A product with this slug already exists." }, { status: 409 }),
  );
  assert.deepEqual(await conflict.submit("product-1", { slug: "taken-slug" }), {
    kind: "error",
    message: "A product with this slug already exists.",
  });

  const failed = createProductEditSubmitter(async () =>
    Response.json({ error: "postgres://private" }, { status: 500 }),
  );
  assert.deepEqual(await failed.submit("product-1", { name: "New name" }), {
    kind: "error",
    message: "We could not save this product. Please try again.",
  });
});

test("prevents repeated submissions while a PATCH is processing", async () => {
  let calls = 0;
  let resolveResponse: ((response: Response) => void) | undefined;
  const pendingResponse = new Promise<Response>((resolve) => { resolveResponse = resolve; });
  const submitter = createProductEditSubmitter(async () => {
    calls += 1;
    return pendingResponse;
  });

  const first = submitter.submit("product-1", { name: "New name" });
  assert.ok(first);
  assert.equal(submitter.submit("product-1", { name: "Another name" }), null);
  assert.equal(calls, 1);
  resolveResponse?.(Response.json({ product }));
  assert.equal((await first).kind, "updated");
});
