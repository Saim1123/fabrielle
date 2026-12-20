import Link from "next/link";

import { ProductImage } from "./product-image";

import type {
  AdminProductListResponse,
  AdminProductStatus,
  ProductStatusAction,
} from "@/lib/admin-product-listing.mts";
import { formatUnverifiedAmount } from "@/lib/currency.mts";

interface Props {
  products: AdminProductListResponse["products"];
  busyProductId: string | null;
  onAction: (productId: string, action: ProductStatusAction) => void;
  onClearFilters: () => void;
  emptyState?: "empty" | "no-results" | null;
}

const productStatusLabel = (status: AdminProductStatus): string => {
  return status === "DRAFT"
    ? "Draft"
    : status === "ACTIVE"
      ? "Active"
      : "Archived";
};

const formatDate = (value: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-PK", {
    dateStyle: "medium",
    timeZone: "Asia/Karachi",
  }).format(date);
};

export const ProductRows = ({
  products,
  busyProductId,
  onAction,
  onClearFilters,
  emptyState = null,
}: Props) => {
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
            <th scope="col">
              <span className="admin-sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {emptyState && (
            <tr className="admin-product-table__empty-row">
              <td className="admin-product-table__empty-cell" colSpan={6}>
                <div className="admin-products__table-empty">
                  {emptyState === "empty" ? (
                    <>
                      <span
                        className="admin-products__empty-mark"
                        aria-hidden="true"
                      >
                        F
                      </span>
                      <h3>Your catalog is ready for its first piece.</h3>
                      <p>
                        New products will appear here as soon as they are added.
                      </p>
                      <Link
                        className="admin-products__state-link"
                        href="/admin/products/new"
                      >
                        Add your first product
                      </Link>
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
          )}

          {products.map((product) => {
            const action =
              product.status === "ARCHIVED" ? "restore" : "archive";
            const actionPending = busyProductId === product.id;
            const processing = busyProductId !== null;

            return (
              <tr key={product.id}>
                <td
                  className="admin-product-table__product"
                  data-label="Product"
                >
                  <ProductImage
                    name={product.name}
                    image={product.primaryImage}
                  />
                  <div className="admin-product-table__identity">
                    <Link
                      className="admin-product-table__name"
                      href={`/admin/products/editor?productId=${encodeURIComponent(product.id)}`}
                    >
                      {product.name}
                    </Link>
                    <span className="admin-product-table__slug">
                      /{product.slug}
                    </span>
                    <span className="admin-product-table__variants">
                      {product.variantCount}{" "}
                      {product.variantCount === 1 ? "variant" : "variants"}
                    </span>
                  </div>
                </td>
                <td data-label="Category">
                  {product.category?.name ?? "Uncategorized"}
                </td>
                <td className="admin-product-table__price" data-label="Price">
                  {formatUnverifiedAmount(product.price)}
                </td>
                <td data-label="Status">
                  <span
                    className={`admin-product-status admin-product-status--${product.status.toLowerCase()}`}
                  >
                    {productStatusLabel(product.status)}
                  </span>
                </td>
                <td className="admin-product-table__date" data-label="Created">
                  {formatDate(product.createdAt)}
                </td>
                <td
                  className="admin-product-table__actions"
                  data-label="Actions"
                >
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
                      ? action === "archive"
                        ? "Archiving…"
                        : "Restoring…"
                      : action === "archive"
                        ? "Archive"
                        : "Restore"}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
