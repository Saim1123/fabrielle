import {
  createProductVariantSchema,
  productSizeTypeSchema,
  updateProductVariantSchema,
  type CreateProductVariantInput,
  type ProductSizeTypeInput,
  type UpdateProductVariantInput,
} from "./schemas/product.mts";
import { sortProductImages, type ProductImageSummary } from "./admin-product-image-ui.mts";

export type ProductVariantFormValues = {
  sizeType: ProductSizeTypeInput;
  sizeLabel: string;
  sku: string;
  priceOverride: string;
  stockOnHand: string;
  stockReserved: string;
  isAvailable: boolean;
};

export type ProductVariantFormErrors = Record<string, string>;
export type VariantFormMode = "create" | "update";
export type ProductSizeType = ProductSizeTypeInput;

export type ProductVariantSummary = {
  id: string;
  sku: string;
  sizeType: ProductSizeTypeInput;
  sizeLabel: string;
  priceOverride: number | string | null;
  stockOnHand: number;
  stockReserved: number;
  isAvailable: boolean;
};

export function getProductVariantAvailableStock(
  variant: Pick<ProductVariantSummary, "stockOnHand" | "stockReserved">,
): number {
  return variant.stockOnHand - variant.stockReserved;
}

export function getProductVariantAvailability(
  variant: Pick<ProductVariantSummary, "isAvailable" | "stockOnHand" | "stockReserved">,
): "Available" | "Out of stock" | "Unavailable" {
  if (!variant.isAvailable) return "Unavailable";
  return getProductVariantAvailableStock(variant) > 0 ? "Available" : "Out of stock";
}

export type ProductVariantPageData = {
  id: string;
  name: string;
  slug: string;
  price: number | string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  variants: ProductVariantSummary[];
  images: ProductImageSummary[];
};

export type ProductVariantPageResult =
  | { kind: "loaded"; product: ProductVariantPageData }
  | { kind: "error"; message: string };

export function getProductVariantPageViewState(
  loading: boolean,
  result: ProductVariantPageResult | null,
): "loading" | "error" | "loaded" {
  if (loading || !result) return "loading";
  return result.kind;
}

export function buildProductVariantPayload(values: ProductVariantFormValues): Record<string, unknown> {
  const priceOverride = values.priceOverride.trim() ? Number(values.priceOverride) : null;
  return {
    sizeType: values.sizeType,
    sizeLabel: values.sizeLabel,
    sku: values.sku,
    priceOverride,
    stockOnHand: values.stockOnHand.trim() ? Number(values.stockOnHand) : Number.NaN,
    stockReserved: values.stockReserved.trim() ? Number(values.stockReserved) : Number.NaN,
    isAvailable: values.isAvailable,
  };
}

export function validateProductVariantForm(
  values: ProductVariantFormValues,
  mode: VariantFormMode,
):
  | { success: true; data: CreateProductVariantInput | UpdateProductVariantInput }
  | { success: false; errors: ProductVariantFormErrors } {
  const payload = buildProductVariantPayload(values);
  const parsed = mode === "create"
    ? createProductVariantSchema.safeParse(payload)
    : updateProductVariantSchema.safeParse(payload);

  if (parsed.success) return { success: true, data: parsed.data };

  const errors: ProductVariantFormErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path.length > 0 ? String(issue.path[0]) : "form";
    let message = issue.message;

    if (issue.code === "invalid_type" && field === "sizeLabel") message = "Enter a size label.";
    else if (issue.code === "invalid_type" && field === "sku") message = "Enter a valid SKU.";
    else if (issue.code === "invalid_type" && field === "stockOnHand") message = "Enter a whole stock quantity.";
    else if (issue.code === "invalid_type" && field === "stockReserved") message = "Enter a whole reserved quantity.";
    else if (issue.code === "too_small" && field === "stockOnHand") message = "Stock on hand cannot be negative.";
    else if (issue.code === "too_small" && field === "stockReserved") message = "Reserved stock cannot be negative.";
    else if (field === "form") message = "Review the variant details.";

    errors[field] ??= message;
  }

  return { success: false, errors };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMoney(value: unknown): value is number | string {
  return (
    (typeof value === "number" && Number.isFinite(value)) ||
    (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value)))
  );
}

function isSizeType(value: unknown): value is ProductSizeType {
  return productSizeTypeSchema.safeParse(value).success;
}

function isVariant(value: unknown): value is ProductVariantSummary {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.sku === "string" &&
    isSizeType(value.sizeType) &&
    typeof value.sizeLabel === "string" &&
    (isMoney(value.priceOverride) || value.priceOverride === null) &&
    typeof value.stockOnHand === "number" &&
    Number.isInteger(value.stockOnHand) &&
    value.stockOnHand >= 0 &&
    typeof value.stockReserved === "number" &&
    Number.isInteger(value.stockReserved) &&
    value.stockReserved >= 0 &&
    typeof value.isAvailable === "boolean"
  );
}

function isProductImage(value: unknown): value is ProductImageSummary {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.url === "string" &&
    (typeof value.altText === "string" || value.altText === null) &&
    typeof value.sortOrder === "number" &&
    Number.isInteger(value.sortOrder) &&
    value.sortOrder >= 0 &&
    typeof value.isPrimary === "boolean"
  );
}

function isProductStatus(value: unknown): value is ProductVariantPageData["status"] {
  return value === "DRAFT" || value === "ACTIVE" || value === "ARCHIVED";
}

function parseProductVariantPage(value: unknown): ProductVariantPageData | null {
  if (!isRecord(value) || !isRecord(value.product)) return null;
  const product = value.product;

  if (
    typeof product.id !== "string" ||
    typeof product.name !== "string" ||
    typeof product.slug !== "string" ||
    !isMoney(product.price) ||
    !isProductStatus(product.status) ||
    !Array.isArray(product.variants) ||
    !product.variants.every(isVariant) ||
    !Array.isArray(product.images) ||
    !product.images.every(isProductImage)
  ) {
    return null;
  }

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: product.price,
    status: product.status,
    variants: product.variants,
    images: sortProductImages(product.images),
  };
}

function safeReadError(status: number, body: unknown): string {
  if (status === 401) return "Your session has expired. Sign in again to manage variants.";
  if (status === 403) return "You do not have permission to manage product variants.";
  if (status === 404) return "Product not found.";
  if (
    status === 400 &&
    isRecord(body) &&
    body.error === "Invalid product ID."
  ) {
    return "This product link is invalid.";
  }
  return "Unable to load product variants. Please try again.";
}

export async function loadProductVariantPage(
  productId: string,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<ProductVariantPageResult> {
  if (!productId.trim()) return { kind: "error", message: "Product ID is missing from this link." };

  try {
    const response = await fetcher(`/api/admin/products/${encodeURIComponent(productId)}`, { signal });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }

    if (!response.ok) return { kind: "error", message: safeReadError(response.status, body) };
    const product = parseProductVariantPage(body);
    return product
      ? { kind: "loaded", product }
      : { kind: "error", message: "Product details could not be read. Please try again." };
  } catch {
    return { kind: "error", message: "Unable to reach the product service. Please try again." };
  }
}

export type VariantMutationResult =
  | { kind: "success"; variant: ProductVariantSummary | null }
  | { kind: "cancelled" }
  | { kind: "error"; message: string };

function safeMutationError(status: number, body: unknown, action: "create" | "update" | "delete"): string {
  const serverError = isRecord(body) && typeof body.error === "string" ? body.error : "";

  if (status === 401) return "Your session has expired. Sign in again and retry.";
  if (status === 403) return "You do not have permission to manage product variants.";
  if (status === 404) {
    return serverError === "Product not found."
      ? "Product not found. Return to the product list and reopen it."
      : "Variant not found for this product. Refresh and try again.";
  }
  if (status === 409) {
    if (serverError === "Variant is referenced by existing order items.") return "This variant is used by order history and cannot be deleted.";
    if (serverError === "Variant usage changed during deletion. Please retry.") return "Variant usage changed. Refresh the list and try again.";
    return "A variant with this SKU or size already exists.";
  }
  if (status === 400) {
    if (serverError === "Reserved stock cannot exceed stock on hand.") return serverError;
    return "Review the size, SKU, price, and inventory values.";
  }

  return action === "create"
    ? "Unable to create variant. Please try again."
    : action === "update"
      ? "Unable to update variant. Please try again."
      : "Unable to delete variant. Please try again.";
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function createProductVariantApi(fetcher: typeof fetch = fetch) {
  const pending = new Set<string>();

  function send(
    key: string,
    action: "create" | "update" | "delete",
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    payload?: CreateProductVariantInput | UpdateProductVariantInput,
  ): Promise<VariantMutationResult | null> | null {
    if (pending.has(key)) return null;
    pending.add(key);

    return (async () => {
      try {
        const response = await fetcher(url, {
          method,
          ...(payload ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          } : {}),
        });
        const body = await readJson(response);
        if (!response.ok) return { kind: "error", message: safeMutationError(response.status, body, action) };

        if (action === "delete") {
          if (isRecord(body) && isRecord(body.variant) && typeof body.variant.id === "string") {
            return { kind: "success", variant: null };
          }
          return { kind: "error", message: "The deletion could not be confirmed. Refresh and try again." };
        }

        if (isRecord(body) && isVariant(body.variant)) return { kind: "success", variant: body.variant };
        return { kind: "error", message: "The variant update could not be confirmed. Refresh and try again." };
      } catch {
        return {
          kind: "error",
          message: action === "create"
            ? "Unable to reach the product service. Please try again."
            : action === "update"
              ? "Unable to update variant. Please try again."
              : "Unable to delete variant. Please try again.",
        };
      } finally {
        pending.delete(key);
      }
    })();
  }

  return {
    create(productId: string, payload: CreateProductVariantInput) {
      return send(
        `create:${productId}`,
        "create",
        `/api/admin/products/${encodeURIComponent(productId)}/variants`,
        "POST",
        payload,
      );
    },
    update(productId: string, variantId: string, payload: UpdateProductVariantInput) {
      return send(
        `update:${variantId}`,
        "update",
        `/api/admin/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`,
        "PATCH",
        payload,
      );
    },
    delete(
      productId: string,
      variantId: string,
      confirmDelete: () => boolean,
    ): Promise<VariantMutationResult | null> | { kind: "cancelled" } | null {
      const key = `delete:${variantId}`;
      if (pending.has(key)) return null;
      if (!confirmDelete()) return { kind: "cancelled" };

      return send(
        key,
        "delete",
        `/api/admin/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`,
        "DELETE",
      );
    },
  };
}
