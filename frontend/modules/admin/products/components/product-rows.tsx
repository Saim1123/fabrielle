import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/button";

import { ProductImage } from "./product-image";

import type {
  AdminProductListResponse,
  AdminProductStatus,
} from "@/lib/admin-product-listing.mts";
import { formatUnverifiedAmount } from "@/lib/currency.mts";

interface Props {
  products: AdminProductListResponse["products"];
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
            <tr>
              <td className="admin-product-table__empty-cell" colSpan={6}>
                <div className="admin-products__table-empty">
                  {emptyState === "empty" ? (
                    <>
                      <h3>Your catalog is ready for its first piece.</h3>
                      <p>
                        New products will appear here as soon as they are added.
                      </p>
                      <Button
                        type="link"
                        href="/admin/products/new"
                        ariaLabel="Add product"
                        text="Add your first product"
                        icon={PlusIcon}
                      />
                    </>
                  ) : (
                    <>
                      <h3>No products match these filters.</h3>
                      <p>Try another product name or status.</p>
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
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
