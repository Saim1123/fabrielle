import assert from "node:assert/strict";
import test from "node:test";

import {
  createProductImageApi,
  getNextProductImageSortOrder,
  getProductImagePageViewState,
  getProductImagePreviewState,
  loadProductImagePage,
  sortProductImages,
  validateProductImageForm,
  type ProductImageFormValues,
  type ProductImageSummary,
} from "../lib/admin-product-image-ui.mts";

const validValues: ProductImageFormValues = {
  url: "https://cdn.fabrielle.com/front.webp",
  altText: "Front of the embroidered suit",
  sortOrder: "2",
  isPrimary: false,
};

const image: ProductImageSummary = {
  id: "image-1",
  url: "https://cdn.fabrielle.com/front.webp",
  altText: "Front",
  sortOrder: 0,
  isPrimary: true,
};

const imageResponse = { image: { ...image, createdAt: "2026-12-01T00:00:00.000Z" } };

test("validates image URLs, optional alt text and non-negative integer order with the shared Zod schema", () => {
  const valid = validateProductImageForm(validValues, "create");
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.url, validValues.url);
    assert.equal(valid.data.sortOrder, 2);
    assert.equal(valid.data.altText, validValues.altText);
  }

  const optionalAlt = validateProductImageForm({ ...validValues, altText: " " }, "create");
  assert.equal(optionalAlt.success, true);
  if (optionalAlt.success) assert.equal(optionalAlt.data.altText, null);

  const badUrl = validateProductImageForm({ ...validValues, url: "ftp://cdn.fabrielle.com/front.webp" }, "create");
  assert.equal(badUrl.success, false);
  if (!badUrl.success) assert.ok(badUrl.errors.url);

  const badOrder = validateProductImageForm({ ...validValues, sortOrder: "-1" }, "create");
  assert.equal(badOrder.success, false);
  if (!badOrder.success) assert.ok(badOrder.errors.sortOrder);
});

test("sorts images by supported sortOrder, with a stable ID tie-breaker", () => {
  const unsorted = [
    { ...image, id: "image-b", sortOrder: 3 },
    { ...image, id: "image-c", sortOrder: 0, isPrimary: false },
    { ...image, id: "image-a", sortOrder: 3, isPrimary: false },
  ];
  assert.deepEqual(sortProductImages(unsorted).map((item) => item.id), ["image-c", "image-a", "image-b"]);
  assert.equal(getNextProductImageSortOrder(unsorted), 4);
});

test("loads image data from the existing product detail response", async () => {
  let url = "";
  const fetcher: typeof fetch = async (input) => {
    url = String(input);
    return Response.json({ product: { images: [{ ...image, sortOrder: 2 }, { ...image, id: "image-0", sortOrder: 0 }] } });
  };

  const result = await loadProductImagePage("product /1", fetcher);
  assert.equal(url, "/api/admin/products/product%20%2F1");
  assert.deepEqual(result.kind, "loaded");
  if (result.kind === "loaded") assert.deepEqual(result.images.map((item) => item.sortOrder), [0, 2]);
  assert.equal(getProductImagePageViewState(false, result), "images");
});

test("uses clear loading, empty and error states and safe read errors", async () => {
  assert.equal(getProductImagePageViewState(true, null), "loading");
  const empty = await loadProductImagePage("product-1", async () => Response.json({ product: { images: [] } }));
  assert.equal(getProductImagePageViewState(false, empty), "empty");

  const failed = await loadProductImagePage("product-1", async () =>
    Response.json({ error: "private database details" }, { status: 500 }),
  );
  assert.deepEqual(failed, { kind: "error", message: "Unable to load product images. Please try again." });
  assert.equal(getProductImagePageViewState(false, failed), "error");
});

test("broken, malformed, and non-HTTP image URLs use the placeholder state", () => {
  assert.equal(getProductImagePreviewState(image.url, false), "image");
  assert.equal(getProductImagePreviewState(image.url, true), "placeholder");
  assert.equal(getProductImagePreviewState("/local.png", false), "placeholder");
  assert.equal(getProductImagePreviewState("not a URL", false), "placeholder");
});

test("adds an image with the API payload and response structure", async () => {
  const requests: Array<{ url: string; method: string | undefined; body: unknown }> = [];
  const api = createProductImageApi(async (input, init) => {
    requests.push({
      url: String(input),
      method: init?.method,
      body: JSON.parse(String(init?.body)),
    });
    return Response.json(imageResponse, { status: 201 });
  });

  const response = await api.add("product-1", {
    url: validValues.url,
    altText: validValues.altText,
    sortOrder: 2,
    isPrimary: true,
  });

  assert.deepEqual(requests[0], {
    url: "/api/admin/products/product-1/images",
    method: "POST",
    body: { url: validValues.url, altText: validValues.altText, sortOrder: 2, isPrimary: true },
  });
  assert.deepEqual(response, { kind: "success", image: imageResponse.image });
});

test("selects primary image through the PATCH API", async () => {
  let request: { url: string; method: string | undefined; body: unknown } | null = null;
  const api = createProductImageApi(async (input, init) => {
    request = { url: String(input), method: init?.method, body: JSON.parse(String(init?.body)) };
    return Response.json({ image: { ...image, id: "image-2", isPrimary: true } });
  });

  const response = await api.update("product-1", "image-2", { isPrimary: true });
  assert.deepEqual(request, {
    url: "/api/admin/products/product-1/images/image-2",
    method: "PATCH",
    body: { isPrimary: true },
  });
  assert.ok(response);
  assert.equal(response.kind, "success");
});

test("updates only submitted metadata so omitted image fields remain unchanged", async () => {
  let body: unknown;
  let method: string | undefined;
  const api = createProductImageApi(async (_input, init) => {
    method = init?.method;
    body = JSON.parse(String(init?.body));
    return Response.json({ image: { ...image, altText: "Updated back view" } });
  });

  const response = await api.update("product-1", "image-1", { altText: "Updated back view" });
  assert.equal(method, "PATCH");
  assert.deepEqual(body, { altText: "Updated back view" });
  assert.ok(response);
  assert.equal(response.kind, "success");
});

test("requires delete confirmation and sends a valid DELETE only when accepted", async () => {
  let count = 0;
  const api = createProductImageApi(async (_input, init) => {
    count += 1;
    assert.equal(init?.method, "DELETE");
    return Response.json({ image: { id: "image-1" } });
  });

  assert.deepEqual(api.delete("product-1", "image-1", () => false), { kind: "cancelled" });
  assert.equal(count, 0);
  const pending = api.delete("product-1", "image-1", () => true);
  assert.ok(pending && "then" in pending);
  assert.deepEqual(await pending, { kind: "success", image: null });
  assert.equal(count, 1);
});

test("prevents repeated image mutations for one product while a request is pending", async () => {
  let count = 0;
  let resolveResponse: ((response: Response) => void) | undefined;
  const responsePromise = new Promise<Response>((resolve) => { resolveResponse = resolve; });
  const api = createProductImageApi(async () => {
    count += 1;
    return responsePromise;
  });

  const first = api.add("product-1", {
    url: validValues.url,
    altText: null,
    sortOrder: 0,
    isPrimary: false,
  });
  assert.ok(first);
  assert.equal(api.update("product-1", "image-1", { isPrimary: true }), null);
  assert.equal(count, 1);
  resolveResponse?.(Response.json(imageResponse, { status: 201 }));
  assert.equal((await first).kind, "success");
});

test("hides unexpected API and database errors from image mutation messages", async () => {
  const api = createProductImageApi(async () =>
    Response.json({ error: "postgres://sensitive connection data" }, { status: 500 }),
  );
  assert.deepEqual(await api.add("product-1", {
    url: validValues.url,
    altText: null,
    sortOrder: 0,
    isPrimary: false,
  }), {
    kind: "error",
    message: "Unable to add image. Please try again.",
  });
});
