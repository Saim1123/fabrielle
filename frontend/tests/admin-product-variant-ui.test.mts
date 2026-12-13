import assert from "node:assert/strict";
import test from "node:test";

import {
  createProductVariantApi,
  getProductVariantAvailability,
  getProductVariantAvailableStock,
  getProductVariantPageViewState,
  loadProductVariantPage,
  validateProductVariantForm,
  type ProductVariantFormValues,
  type ProductVariantSummary,
} from "../lib/admin-product-variant-ui.mts";
import type {
  CreateProductVariantInput,
  UpdateProductVariantInput,
} from "../lib/schemas/product.mts";

const validValues: ProductVariantFormValues = {
  sizeType: "STANDARD",
  sizeLabel: "M",
  sku: "FAB-SUMMER-M",
  priceOverride: "12500.50",
  stockOnHand: "8",
  stockReserved: "2",
  isAvailable: true,
};

const createPayload: CreateProductVariantInput = {
  sizeType: "STANDARD",
  sizeLabel: "M",
  sku: "FAB-SUMMER-M",
  priceOverride: 12500.5,
  stockOnHand: 8,
  stockReserved: 2,
  isAvailable: true,
};

const listedVariant: ProductVariantSummary = {
  id: "variant-1",
  sku: "FAB-SUMMER-M",
  sizeType: "STANDARD",
  sizeLabel: "M",
  priceOverride: "12500.50",
  stockOnHand: 8,
  stockReserved: 2,
  isAvailable: true,
};

const productDetailResponse = {
  product: {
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
    variants: [listedVariant],
    images: [],
  },
};

test("validates standard and custom sizes through the existing Zod variant schema", () => {
  const standard = validateProductVariantForm(validValues, "create");
  assert.equal(standard.success, true);
  if (standard.success) assert.equal(standard.data.sizeType, "STANDARD");

  const custom = validateProductVariantForm({ ...validValues, sizeType: "CUSTOM", sizeLabel: "Made to measure" }, "create");
  assert.equal(custom.success, true);
  if (custom.success) assert.equal(custom.data.sizeType, "CUSTOM");
});

test("reports required fields, duplicate-inventory rule, invalid price, and invalid SKU inputs", () => {
  const missing = validateProductVariantForm({ ...validValues, sku: "", sizeLabel: "" }, "create");
  assert.equal(missing.success, false);
  if (!missing.success) {
    assert.ok(missing.errors.sku);
    assert.ok(missing.errors.sizeLabel);
  }

  const reservedTooHigh = validateProductVariantForm({ ...validValues, stockOnHand: "3", stockReserved: "4" }, "create");
  assert.equal(reservedTooHigh.success, false);
  if (!reservedTooHigh.success) assert.equal(reservedTooHigh.errors.stockReserved, "Reserved stock cannot exceed stock on hand.");

  const invalidStock = validateProductVariantForm({ ...validValues, stockOnHand: "-1" }, "create");
  assert.equal(invalidStock.success, false);
  if (!invalidStock.success) assert.ok(invalidStock.errors.stockOnHand);

  const decimalStock = validateProductVariantForm({ ...validValues, stockReserved: "1.5" }, "create");
  assert.equal(decimalStock.success, false);
  if (!decimalStock.success) assert.ok(decimalStock.errors.stockReserved);

  const invalidPrice = validateProductVariantForm({ ...validValues, priceOverride: "-20" }, "create");
  assert.equal(invalidPrice.success, false);
  if (!invalidPrice.success) assert.ok(invalidPrice.errors.priceOverride);

  const invalidSku = validateProductVariantForm({ ...validValues, sku: "sku with spaces" }, "create");
  assert.equal(invalidSku.success, false);
  if (!invalidSku.success) assert.ok(invalidSku.errors.sku);
});

test("validates a partial variant update with the existing update schema", () => {
  const partial: ProductVariantFormValues = { ...validValues, sku: "FAB-SUMMER-M-REV2" };
  const result = validateProductVariantForm(partial, "update");
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.sku, "FAB-SUMMER-M-REV2");
});

test("loads product and ordered variant details from the existing product detail API", async () => {
  let requestUrl = "";
  const fetcher: typeof fetch = async (input) => {
    requestUrl = String(input);
    return Response.json(productDetailResponse);
  };

  const result = await loadProductVariantPage("product-1", fetcher);

  assert.equal(requestUrl, "/api/admin/products/product-1");
  assert.equal(result.kind, "loaded");
  if (result.kind === "loaded") {
    assert.equal(result.product.name, "Summer Lawn Suit");
    assert.equal(result.product.variants[0]?.sku, "FAB-SUMMER-M");
    assert.equal(result.product.categoryId, "category-1");
    assert.deepEqual(result.product.collections.map((collection) => collection.id), ["collection-1"]);
    assert.equal(result.product.description, "A considered summer set.");
  }
});

test("returns a clear product lookup error for missing or unavailable records", async () => {
  assert.deepEqual(await loadProductVariantPage("", async () => Response.json({})), {
    kind: "error",
    message: "Product ID is missing from this link.",
  });

  assert.deepEqual(await loadProductVariantPage("missing", async () => Response.json({ error: "Product not found." }, { status: 404 })), {
    kind: "error",
    message: "Product not found.",
  });

  assert.deepEqual(await loadProductVariantPage("product-1", async () => Response.json({ error: "private database detail" }, { status: 500 })), {
    kind: "error",
    message: "Unable to load product variants. Please try again.",
  });
});

test("selects loading, error, and loaded route states", async () => {
  assert.equal(getProductVariantPageViewState(true, null), "loading");
  const failed = await loadProductVariantPage("product-1", async () =>
    Response.json({ error: "private" }, { status: 500 }),
  );
  assert.equal(getProductVariantPageViewState(false, failed), "error");
  const loaded = await loadProductVariantPage("product-1", async () => Response.json(productDetailResponse));
  assert.equal(getProductVariantPageViewState(false, loaded), "loaded");
});

test("calculates available inventory and displays manual and stock availability distinctly", () => {
  assert.equal(getProductVariantAvailableStock(listedVariant), 6);
  assert.equal(getProductVariantAvailability(listedVariant), "Available");
  assert.equal(getProductVariantAvailability({ ...listedVariant, stockReserved: 8 }), "Out of stock");
  assert.equal(getProductVariantAvailability({ ...listedVariant, isAvailable: false }), "Unavailable");
});

test("creates a variant using the existing endpoint and response contract", async () => {
  const requests: Array<{ url: string; method: string | undefined; body: unknown }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    requests.push({ url: String(input), method: init?.method, body: JSON.parse(String(init?.body)) });
    return Response.json({ variant: listedVariant }, { status: 201 });
  };
  const api = createProductVariantApi(fetcher);

  const response = await api.create("product-1", createPayload);

  const request = requests[0];
  assert.ok(request);
  assert.equal(request.url, "/api/admin/products/product-1/variants");
  assert.equal(request.method, "POST");
  assert.equal((request.body as Record<string, unknown>).sizeType, "STANDARD");
  assert.equal(response?.kind, "success");
});

test("updates a variant with PATCH while preserving omitted fields in a partial payload", async () => {
  const partial: UpdateProductVariantInput = { sku: "FAB-SUMMER-M-UPDATED" };
  let body: unknown = null;
  let method: string | undefined;
  const fetcher: typeof fetch = async (_input, init) => {
    method = init?.method;
    body = JSON.parse(String(init?.body));
    return Response.json({ variant: { ...listedVariant, sku: partial.sku } });
  };
  const api = createProductVariantApi(fetcher);

  const response = await api.update("product-1", "variant-1", partial);

  assert.equal(method, "PATCH");
  assert.deepEqual(body, partial);
  assert.equal(response?.kind, "success");
});

test("maps duplicate SKU or size and inventory conflicts to clear safe messages", async () => {
  const duplicateApi = createProductVariantApi(async () =>
    Response.json({ error: "A variant with this SKU or size already exists." }, { status: 409 }),
  );
  const duplicate = await duplicateApi.create("product-1", createPayload);
  assert.deepEqual(duplicate, { kind: "error", message: "A variant with this SKU or size already exists." });

  const inventoryApi = createProductVariantApi(async () =>
    Response.json({ error: "Reserved stock cannot exceed stock on hand." }, { status: 400 }),
  );
  const inventory = await inventoryApi.update("product-1", "variant-1", { stockReserved: 10 });
  assert.deepEqual(inventory, { kind: "error", message: "Reserved stock cannot exceed stock on hand." });
});

test("requires confirmation before deleting and sends DELETE only when confirmed", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async (_input, init) => {
    calls += 1;
    assert.equal(init?.method, "DELETE");
    return Response.json({ variant: { id: "variant-1" } });
  };
  const api = createProductVariantApi(fetcher);

  const cancelled = api.delete("product-1", "variant-1", () => false);
  assert.deepEqual(cancelled, { kind: "cancelled" });
  assert.equal(calls, 0);

  const request = api.delete("product-1", "variant-1", () => true);
  assert.ok(request && "then" in request);
  assert.deepEqual(await request, { kind: "success", variant: null });
  assert.equal(calls, 1);
});

test("prevents repeated mutation requests while the first submission is pending", async () => {
  let callCount = 0;
  let resolveResponse: ((response: Response) => void) | undefined;
  const pendingResponse = new Promise<Response>((resolve) => { resolveResponse = resolve; });
  const api = createProductVariantApi(async () => {
    callCount += 1;
    return pendingResponse;
  });

  const first = api.create("product-1", createPayload);
  assert.ok(first);
  assert.equal(api.create("product-1", createPayload), null);
  assert.equal(callCount, 1);

  resolveResponse?.(Response.json({ variant: listedVariant }, { status: 201 }));
  assert.equal((await first)?.kind, "success");
});

test("hides unexpected server details from mutation errors", async () => {
  const api = createProductVariantApi(async () =>
    Response.json({ error: "postgres://secret" }, { status: 500 }),
  );
  assert.deepEqual(await api.create("product-1", createPayload), {
    kind: "error",
    message: "Unable to create variant. Please try again.",
  });
});
