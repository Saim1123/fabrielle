import assert from "node:assert/strict";
import test from "node:test";

import {
  buildAdminProductListUrl,
  getProductListViewState,
  parseAdminProductListResponse,
  submitProductStatusAction,
} from "../lib/admin-product-listing.mts";

const baseQuery = {
  page: 1,
  limit: 20,
  search: "",
  status: "ALL" as const,
  sortBy: "createdAt" as const,
  sortOrder: "desc" as const,
};

const product = {
  id: "product-1",
  name: "Embroidered Lawn Suit",
  slug: "embroidered-lawn-suit",
  shortDescription: "A light embroidered lawn suit.",
  price: "12500.00",
  compareAtPrice: null,
  status: "ACTIVE",
  isFeatured: false,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  primaryImage: { url: "https://cdn.fabrielle.com/suit.webp", altText: "Suit" },
  category: { id: "category-1", name: "Ready to Wear", slug: "ready-to-wear" },
  collections: [],
  variantCount: 3,
};

const listingResponse = {
  products: [product],
  pagination: {
    page: 1,
    limit: 20,
    total: 1,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  },
};

test("builds search, status filter, sorting, and pagination using the API query contract", () => {
  const url = buildAdminProductListUrl({
    ...baseQuery,
    page: 3,
    limit: 25,
    search: "  Eid Suit  ",
    status: "ACTIVE",
    sortBy: "price",
    sortOrder: "asc",
  });

  assert.equal(
    url,
    "/api/admin/products?page=3&limit=25&sortBy=price&sortOrder=asc&search=Eid+Suit&status=ACTIVE",
  );
});

test("omits the all-status filter and blank search while retaining default sort and page values", () => {
  assert.equal(
    buildAdminProductListUrl({ ...baseQuery, search: "   " }),
    "/api/admin/products?page=1&limit=20&sortBy=createdAt&sortOrder=desc",
  );
});

test("parses the intentional product-list response fields, including serialized decimal prices", () => {
  assert.deepEqual(parseAdminProductListResponse(listingResponse), listingResponse);
  assert.equal(parseAdminProductListResponse({ products: [{ id: "private" }], pagination: {} }), null);
});

test("selects loading, API error, empty catalog, no-results, and results states", () => {
  assert.equal(getProductListViewState({ loading: true, error: null, total: 0, search: "", status: "ALL" }), "loading");
  assert.equal(getProductListViewState({ loading: false, error: "Unavailable", total: 0, search: "", status: "ALL" }), "error");
  assert.equal(getProductListViewState({ loading: false, error: null, total: 0, search: "", status: "ALL" }), "empty");
  assert.equal(getProductListViewState({ loading: false, error: null, total: 0, search: "kurta", status: "ALL" }), "no-results");
  assert.equal(getProductListViewState({ loading: false, error: null, total: 0, search: "", status: "ARCHIVED" }), "no-results");
  assert.equal(getProductListViewState({ loading: false, error: null, total: 5, search: "", status: "ALL" }), "results");
});

test("archive action posts to the existing archive route and accepts its intentional response", async () => {
  let request: { url: string; method: string | undefined } | null = null;
  const fetcher: typeof fetch = async (input, init) => {
    request = { url: String(input), method: init?.method };
    return Response.json({ product: { id: "product-1", status: "ARCHIVED" } });
  };

  const result = await submitProductStatusAction("product-1", "archive", fetcher);

  assert.deepEqual(request, { url: "/api/admin/products/product-1/archive", method: "POST" });
  assert.deepEqual(result, { ok: true, product: { id: "product-1", status: "ARCHIVED" } });
});

test("restore action posts to the existing restore route and preserves its returned status", async () => {
  let request: { url: string; method: string | undefined } | null = null;
  const fetcher: typeof fetch = async (input, init) => {
    request = { url: String(input), method: init?.method };
    return Response.json({ product: { id: "product-1", status: "DRAFT" } });
  };

  const result = await submitProductStatusAction("product-1", "restore", fetcher);

  assert.deepEqual(request, { url: "/api/admin/products/product-1/restore", method: "POST" });
  assert.deepEqual(result, { ok: true, product: { id: "product-1", status: "DRAFT" } });
});

test("reports API action errors and rejects an unconfirmed response shape", async () => {
  const failingFetch: typeof fetch = async () => Response.json({ error: "Product not found." }, { status: 404 });
  const failing = await submitProductStatusAction("product-1", "archive", failingFetch);
  assert.deepEqual(failing, { ok: false, error: "Product not found." });

  const malformedFetch: typeof fetch = async () => Response.json({ success: true });
  const malformed = await submitProductStatusAction("product-1", "restore", malformedFetch);
  assert.deepEqual(malformed, {
    ok: false,
    error: "The product status could not be confirmed. Refresh and try again.",
  });
});

test("uses a safe fallback when the action request cannot reach the API", async () => {
  const fetcher: typeof fetch = async () => {
    throw new Error("private transport details");
  };

  assert.deepEqual(await submitProductStatusAction("product-1", "restore", fetcher), {
    ok: false,
    error: "Unable to restore product.",
  });
});
