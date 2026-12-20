"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { formatUnverifiedAmount } from "@/lib/currency.mts";
import {
  buildAdminProductListUrl,
  getProductListViewState,
  parseAdminProductListResponse,
  submitProductStatusAction,
  type AdminProductListQuery,
  type AdminProductListResponse,
  type AdminProductSortField,
  type AdminProductSortOrder,
  type AdminProductStatus,
  type AdminProductStatusFilter,
  type ProductStatusAction,
} from "@/lib/admin-product-listing.mts";

type ListResult = { data: AdminProductListResponse | null; error: string | null };

function readError(value: unknown, fallback: string): string {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string" &&
    value.error.trim()
  ) {
    return value.error;
  }
  return fallback;
}

function productStatusLabel(status: AdminProductStatus): string {
  return status === "DRAFT" ? "Draft" : status === "ACTIVE" ? "Active" : "Archived";
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-PK", {
    dateStyle: "medium",
    timeZone: "Asia/Karachi",
  }).format(date);
}

function ProductImage({
  name,
  image,
}: {
  name: string;
  image: AdminProductListResponse["products"][number]["primaryImage"];
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className="admin-product-image"
      role="img"
      aria-label={image && !failed ? image.altText || name : `${name} image placeholder`}
    >
      {image && !failed ? (
        <Image
          src={image.url}
          alt={image.altText || name}
          fill
          sizes="(max-width: 760px) 72px, 64px"
          unoptimized
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{name.trim().charAt(0).toUpperCase() || "F"}</span>
      )}
    </div>
  );
}

function ProductRows({
  products,
  busyProductId,
  onAction,
  onClearFilters,
  emptyState = null,
}: {
  products: AdminProductListResponse["products"];
  busyProductId: string | null;
  onAction: (productId: string, action: ProductStatusAction) => void;
  onClearFilters: () => void;
  emptyState?: "empty" | "no-results" | null;
}) {
  return (
    <div className="admin-product-table-wrap">
      <table className="admin-product-table">
        <thead>
          <tr>
            <th scope="col">Product</th>
            <th scope="col">Category</th>
            <th scope="col">Price</th>
            <th scope="col">Status</th>
            <th scope="col">Created</th>
            <th scope="col"><span className="admin-sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {emptyState ? (
            <tr className="admin-product-table__empty-row">
              <td className="admin-product-table__empty-cell" colSpan={6}>
                <div className="admin-products__table-empty">
                  {emptyState === "empty" ? (
                    <>
                      <span className="admin-products__empty-mark" aria-hidden="true">F</span>
                      <h3>Your catalog is ready for its first piece.</h3>
                      <p>New products will appear here as soon as they are added.</p>
                      <Link className="admin-products__state-link" href="/admin/products/new">Add your first product</Link>
                    </>
                  ) : (
                    <>
                      <h3>No products match these filters.</h3>
                      <p>Try another name, slug, or status.</p>
                      <button
                        className="admin-products__retry"
                        type="button"
                        onClick={onClearFilters}
                      >
                        Clear filters
                      </button>
                    </>
                  )}
                </div>
              </td>
            </tr>
          ) : null}
          {products.map((product) => {
            const action = product.status === "ARCHIVED" ? "restore" : "archive";
            const actionPending = busyProductId === product.id;
            const processing = busyProductId !== null;

            return (
              <tr key={product.id}>
                <td className="admin-product-table__product" data-label="Product">
                  <ProductImage name={product.name} image={product.primaryImage} />
                  <div className="admin-product-table__identity">
                    <Link
                      className="admin-product-table__name"
                      href={`/admin/products/editor?productId=${encodeURIComponent(product.id)}`}
                    >
                      {product.name}
                    </Link>
                    <span className="admin-product-table__slug">/{product.slug}</span>
                    <span className="admin-product-table__variants">
                      {product.variantCount} {product.variantCount === 1 ? "variant" : "variants"}
                    </span>
                  </div>
                </td>
                <td data-label="Category">{product.category?.name ?? "Uncategorized"}</td>
                <td className="admin-product-table__price" data-label="Price">{formatUnverifiedAmount(product.price)}</td>
                <td data-label="Status">
                  <span className={`admin-product-status admin-product-status--${product.status.toLowerCase()}`}>
                    {productStatusLabel(product.status)}
                  </span>
                </td>
                <td className="admin-product-table__date" data-label="Created">{formatDate(product.createdAt)}</td>
                <td className="admin-product-table__actions" data-label="Actions">
                  <Link
                    className="admin-product-table__edit"
                    href={`/admin/products/editor?productId=${encodeURIComponent(product.id)}`}
                  >
                    View / edit
                  </Link>
                  <button
                    className="admin-product-table__status-action"
                    type="button"
                    disabled={processing}
                    aria-label={`${action === "archive" ? "Archive" : "Restore"} ${product.name}`}
                    onClick={() => onAction(product.id, action)}
                  >
                    {actionPending
                      ? action === "archive" ? "Archiving…" : "Restoring…"
                      : action === "archive" ? "Archive" : "Restore"}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ProductLoadingRows() {
  return (
    <div className="admin-product-loading" role="status" aria-label="Loading products">
      <span className="admin-sr-only">Loading products…</span>
      {Array.from({ length: 4 }, (_, index) => (
        <div className="admin-product-loading__row" key={index} aria-hidden="true">
          <span /><span /><span />
        </div>
      ))}
    </div>
  );
}

export default function ProductListing() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<AdminProductStatusFilter>("ALL");
  const [sortBy, setSortBy] = useState<AdminProductSortField>("createdAt");
  const [sortOrder, setSortOrder] = useState<AdminProductSortOrder>("desc");
  const [page, setPage] = useState(1);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [settled, setSettled] = useState<{ key: string; result: ListResult } | null>(null);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const actionLock = useRef(false);

  const query: AdminProductListQuery = {
    page,
    limit: 20,
    search,
    status,
    sortBy,
    sortOrder,
  };
  const requestUrl = buildAdminProductListUrl(query);
  const requestKey = `${requestUrl}::${refreshVersion}`;
  const isLoading = settled?.key !== requestKey;
  const listResult = settled?.key === requestKey ? settled.result : null;
  const data = listResult?.data ?? null;
  const error = listResult?.error ?? null;

  useEffect(() => {
    const debounce = window.setTimeout(() => setSearch(searchInput), 250);
    return () => window.clearTimeout(debounce);
  }, [searchInput]);

  useEffect(() => {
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
          setSettled({ key: requestKey, result: { data: null, error: readError(body, "Unable to load products.") } });
          return;
        }

        const parsed = parseAdminProductListResponse(body);
        setSettled({
          key: requestKey,
          result: parsed
            ? { data: parsed, error: null }
            : { data: null, error: "The product list could not be read. Please try again." },
        });
      } catch {
        if (!controller.signal.aborted) {
          setSettled({ key: requestKey, result: { data: null, error: "Unable to load products. Check your connection and try again." } });
        }
      }
    }

    void loadProducts();
    return () => controller.abort();
  }, [requestKey, requestUrl]);

  async function handleStatusAction(productId: string, action: ProductStatusAction) {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusyProductId(productId);
    setActionMessage(null);

    const result = await submitProductStatusAction(productId, action);
    if (result.ok) {
      setActionMessage({
        kind: "success",
        text: action === "archive"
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

  function updateStatus(value: string) {
    setStatus(value as AdminProductStatusFilter);
    setPage(1);
  }

  function updateSortBy(value: string) {
    setSortBy(value as AdminProductSortField);
    setPage(1);
  }

  function updateSortOrder(value: string) {
    setSortOrder(value as AdminProductSortOrder);
    setPage(1);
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
    <section className="admin-products" aria-labelledby="admin-products-title">
      <h2 className="admin-sr-only" id="admin-products-title">Products</h2>

      {actionMessage ? (
        <div
          className={`admin-products__notice admin-products__notice--${actionMessage.kind}`}
          role={actionMessage.kind === "error" ? "alert" : "status"}
        >
          {actionMessage.text}
        </div>
      ) : null}

      <div className="admin-products__tabs" role="group" aria-label="Filter products by status">
        {([
          ["ALL", "All"],
          ["ACTIVE", "Active"],
          ["DRAFT", "Draft"],
          ["ARCHIVED", "Archived"],
        ] as const).map(([value, label]) => (
          <button
            className="admin-products__tab"
            type="button"
            key={value}
            aria-pressed={status === value}
            onClick={() => updateStatus(value)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="admin-products__controls" role="group" aria-label="Product list controls">
        <label className="admin-products__search">
          <span className="admin-sr-only">Search products</span>
          <input
            type="search"
            value={searchInput}
            placeholder="Search products"
            onChange={(event) => {
              setSearchInput(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          <span>Sort by</span>
          <select value={sortBy} onChange={(event) => updateSortBy(event.target.value)}>
            <option value="createdAt">Created date</option>
            <option value="updatedAt">Updated date</option>
            <option value="name">Name</option>
            <option value="price">Price</option>
          </select>
        </label>
        <label>
          <span>Order</span>
          <select value={sortOrder} onChange={(event) => updateSortOrder(event.target.value)}>
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </label>
      </div>

      <p className="admin-products__notice admin-products__notice--info" role="note">
        Currency for existing prices is unverified; stored amounts are shown without a currency label.
      </p>

      {viewState === "loading" ? <ProductLoadingRows /> : null}

      {viewState === "error" ? (
        <div className="admin-products__state" role="alert">
          <h3>Products could not be loaded</h3>
          <p>{error}</p>
          <button className="admin-products__retry" type="button" onClick={() => setRefreshVersion((version) => version + 1)}>
            Try again
          </button>
        </div>
      ) : null}

      {viewState === "empty" ? (
        <ProductRows
          products={[]}
          busyProductId={busyProductId}
          onAction={handleStatusAction}
          onClearFilters={clearFilters}
          emptyState="empty"
        />
      ) : null}

      {viewState === "no-results" ? (
        <ProductRows
          products={[]}
          busyProductId={busyProductId}
          onAction={handleStatusAction}
          onClearFilters={clearFilters}
          emptyState="no-results"
        />
      ) : null}

      {viewState === "results" && data ? (
        <>
          <ProductRows products={data.products} busyProductId={busyProductId} onAction={handleStatusAction} onClearFilters={clearFilters} />
          <div className="admin-products__pagination">
            <p>
              Showing {data.pagination.total === 0 ? 0 : (data.pagination.page - 1) * data.pagination.limit + 1}
              –{Math.min(data.pagination.page * data.pagination.limit, data.pagination.total)} of {data.pagination.total} products
            </p>
            <div className="admin-products__page-controls">
              <button
                type="button"
                disabled={!data.pagination.hasPreviousPage || isLoading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </button>
              <span>Page {data.pagination.page} of {data.pagination.totalPages}</span>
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
      ) : null}
    </section>
  );
}
