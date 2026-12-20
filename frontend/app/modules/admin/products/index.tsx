"use client";

import * as React from "react";

import {
  AdminProductListResponse,
  AdminProductStatus,
  buildAdminProductListUrl,
  getProductListViewState,
  parseAdminProductListResponse,
  ProductStatusAction,
  submitProductStatusAction,
  type AdminProductListQuery,
  type AdminProductStatusFilter,
} from "@/lib/admin-product-listing.mts";

import { ProductLoadingRows } from "./components/product-loading-rows";
import { ProductRows } from "./components/product-rows";

type ListResult = {
  data: AdminProductListResponse | null;
  error: string | null;
};

const productStatusLabel = (status: AdminProductStatus): string => {
  return status === "DRAFT"
    ? "Draft"
    : status === "ACTIVE"
      ? "Active"
      : "Archived";
}

const readError = (value: unknown, fallback: string): string => {
  const error = (value as { error?: unknown })?.error;
  return typeof error === "string" && error.trim() ? error : fallback;
}

const AdminProductsPage = () => {
  const [searchInput, setSearchInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState<AdminProductStatusFilter>("ALL");
  const [page, setPage] = React.useState(1);
  const [refreshVersion, setRefreshVersion] = React.useState(0);
  const [settled, setSettled] = React.useState<{
    key: string;
    result: ListResult;
  } | null>(null);
  const [busyProductId, setBusyProductId] = React.useState<string | null>(null);
  const [actionMessage, setActionMessage] = React.useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const actionLock = React.useRef(false);

  const query: AdminProductListQuery = {
    page,
    limit: 20,
    search,
    status,
  };
  const requestUrl = buildAdminProductListUrl(query);
  const requestKey = `${requestUrl}::${refreshVersion}`;
  const isLoading = settled?.key !== requestKey;
  const listResult = settled?.key === requestKey ? settled.result : null;
  const data = listResult?.data ?? null;
  const error = listResult?.error ?? null;

  React.useEffect(() => {
    const debounce = window.setTimeout(() => setSearch(searchInput), 250);
    return () => window.clearTimeout(debounce);
  }, [searchInput]);

  React.useEffect(() => {
    const controller = new AbortController();

    async function loadProducts() {
      try {
        const response = await fetch(requestUrl, { signal: controller.signal });
        let body: unknown = null;
        try {
          body = await response.json();
        } catch {
          body = null;
        }

        if (!response.ok) {
          setSettled({
            key: requestKey,
            result: {
              data: null,
              error: readError(body, "Unable to load products."),
            },
          });
          return;
        }

        const parsed = parseAdminProductListResponse(body);
        setSettled({
          key: requestKey,
          result: parsed
            ? { data: parsed, error: null }
            : {
                data: null,
                error: "The product list could not be read. Please try again.",
              },
        });
      } catch {
        if (!controller.signal.aborted) {
          setSettled({
            key: requestKey,
            result: {
              data: null,
              error:
                "Unable to load products. Check your connection and try again.",
            },
          });
        }
      }
    }

    void loadProducts();
    return () => controller.abort();
  }, [requestKey, requestUrl]);

  async function handleStatusAction(
    productId: string,
    action: ProductStatusAction,
  ) {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusyProductId(productId);
    setActionMessage(null);

    const result = await submitProductStatusAction(productId, action);
    if (result.ok) {
      setActionMessage({
        kind: "success",
        text:
          action === "archive"
            ? "Product archived."
            : result.product.status === "DRAFT"
              ? "Product restored to draft."
              : `Product remains ${productStatusLabel(result.product.status).toLowerCase()}.`,
      });
      setRefreshVersion((version) => version + 1);
    } else {
      setActionMessage({ kind: "error", text: result.error });
    }

    actionLock.current = false;
    setBusyProductId(null);
  }

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setStatus("ALL");
    setPage(1);
  }

  const viewState = getProductListViewState({
    loading: isLoading,
    error,
    total: data?.pagination.total ?? 0,
    search,
    status,
  });

  return (
    <section className="flex flex-col gap-3" aria-labelledby="admin-products-title">
      {actionMessage && (
        <div
          className={`admin-products__notice admin-products__notice--${actionMessage.kind}`}
          role={actionMessage.kind === "error" ? "alert" : "status"}
        >
          {actionMessage.text}
        </div>
      )}

      <div>
        <input
          type="search"
          placeholder="Search and filter"
          className="w-full border border-gray-400 px-4 py-1.5 rounded-3xl"
        />
      </div>

      {viewState === "loading" && <ProductLoadingRows />}

      {viewState === "error" && (
        <div className="admin-products__state" role="alert">
          <h3>Products could not be loaded</h3>
          <p>{error}</p>
          <button
            className="admin-products__retry"
            type="button"
            onClick={() => setRefreshVersion((version) => version + 1)}
          >
            Try again
          </button>
        </div>
      )}

      {viewState === "empty" && (
        <ProductRows
          products={[]}
          busyProductId={busyProductId}
          onAction={handleStatusAction}
          onClearFilters={clearFilters}
          emptyState="empty"
        />
      )}

      {viewState === "no-results" && (
        <ProductRows
          products={[]}
          busyProductId={busyProductId}
          onAction={handleStatusAction}
          onClearFilters={clearFilters}
          emptyState="no-results"
        />
      )}

      {viewState === "results" && data && (
        <>
          <ProductRows
            products={data.products}
            busyProductId={busyProductId}
            onAction={handleStatusAction}
            onClearFilters={clearFilters}
          />
          <div className="admin-products__pagination">
            <p>
              Showing{" "}
              {data.pagination.total === 0
                ? 0
                : (data.pagination.page - 1) * data.pagination.limit + 1}
              –
              {Math.min(
                data.pagination.page * data.pagination.limit,
                data.pagination.total,
              )}{" "}
              of {data.pagination.total} products
            </p>
            <div className="admin-products__page-controls">
              <button
                type="button"
                disabled={!data.pagination.hasPreviousPage || isLoading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </button>
              <span>
                Page {data.pagination.page} of {data.pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={!data.pagination.hasNextPage || isLoading}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
};

export default AdminProductsPage;
