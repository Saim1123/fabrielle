import {
  loadProductLookups,
  type ProductLookupOption,
} from "./admin-product-form.mts";
import {
  updateProductSchema,
  type ProductStatusInput,
  type UpdateProductInput,
} from "./schemas/product.mts";

export type ProductEditRecord = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  shortDescription: string | null;
  price: number | string;
  compareAtPrice: number | string | null;
  status: ProductStatusInput;
  isFeatured: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  categoryId: string | null;
  category: ProductLookupOption | null;
  collections: ProductLookupOption[];
};

export type ProductEditFormValues = {
  name: string;
  slug: string;
  description: string;
  shortDescription: string;
  price: string;
  compareAtPrice: string;
  status: ProductStatusInput;
  isFeatured: boolean;
  categoryId: string;
  collectionIds: string[];
  seoTitle: string;
  seoDescription: string;
};

export type ProductEditFormErrors = Record<string, string>;

export function isProductEditRecord(value: unknown): value is ProductEditRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const product = value as Record<string, unknown>;
  const isStringOrNull = (item: unknown) => typeof item === "string" || item === null;
  const isMoney = (item: unknown) =>
    (typeof item === "number" && Number.isFinite(item)) ||
    (typeof item === "string" && item.trim() !== "" && Number.isFinite(Number(item)));
  const isOption = (item: unknown): item is ProductLookupOption =>
    typeof item === "object" && item !== null && !Array.isArray(item) &&
    typeof (item as Record<string, unknown>).id === "string" &&
    typeof (item as Record<string, unknown>).name === "string" &&
    typeof (item as Record<string, unknown>).slug === "string";

  return (
    typeof product.id === "string" &&
    typeof product.name === "string" &&
    typeof product.slug === "string" &&
    isStringOrNull(product.description) &&
    isStringOrNull(product.shortDescription) &&
    isMoney(product.price) &&
    (isMoney(product.compareAtPrice) || product.compareAtPrice === null) &&
    (product.status === "DRAFT" || product.status === "ACTIVE" || product.status === "ARCHIVED") &&
    typeof product.isFeatured === "boolean" &&
    isStringOrNull(product.seoTitle) &&
    isStringOrNull(product.seoDescription) &&
    isStringOrNull(product.categoryId) &&
    (product.category === null || isOption(product.category)) &&
    Array.isArray(product.collections) &&
    product.collections.every(isOption)
  );
}

export function toProductEditFormValues(product: ProductEditRecord): ProductEditFormValues {
  return {
    name: product.name,
    slug: product.slug,
    description: product.description ?? "",
    shortDescription: product.shortDescription ?? "",
    price: String(product.price),
    compareAtPrice: product.compareAtPrice === null ? "" : String(product.compareAtPrice),
    status: product.status,
    isFeatured: product.isFeatured,
    categoryId: product.categoryId ?? "",
    collectionIds: product.collections.map((collection) => collection.id),
    seoTitle: product.seoTitle ?? "",
    seoDescription: product.seoDescription ?? "",
  };
}

function numberFromInput(value: string): number {
  return value.trim() ? Number(value) : Number.NaN;
}

export function validateProductEditForm(
  values: ProductEditFormValues,
):
  | { success: true; data: UpdateProductInput }
  | { success: false; errors: ProductEditFormErrors } {
  const parsed = updateProductSchema.safeParse({
    name: values.name,
    slug: values.slug,
    description: values.description.trim() || null,
    shortDescription: values.shortDescription.trim() || null,
    price: numberFromInput(values.price),
    compareAtPrice: values.compareAtPrice.trim() ? numberFromInput(values.compareAtPrice) : null,
    status: values.status,
    isFeatured: values.isFeatured,
    categoryId: values.categoryId || null,
    collectionIds: [...values.collectionIds],
    seoTitle: values.seoTitle.trim() || null,
    seoDescription: values.seoDescription.trim() || null,
  });

  if (parsed.success) return { success: true, data: parsed.data };

  const errors: ProductEditFormErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path.length > 0 ? String(issue.path[0]) : "form";
    let message = issue.message;
    if (field === "slug" && issue.code === "too_small") message = "Enter a URL handle.";
    else if (field === "slug" && issue.code === "invalid_format") message = "Use lowercase letters and numbers separated by single hyphens.";
    else if (field === "price" && issue.code === "invalid_type") message = "Enter a valid base price.";
    else if (field === "price" && issue.code === "too_small") message = "Base price cannot be negative.";
    else if (field === "compareAtPrice" && issue.message.includes("greater than")) message = issue.message;
    else if (field === "compareAtPrice" && issue.code === "invalid_type") message = "Enter a valid compare-at price.";
    else if (field === "categoryId") message = "Choose a valid category.";
    else if (field === "collectionIds") message = "Review the selected collections.";
    else if (field === "form") message = "Please review the product details.";
    errors[field] ??= message;
  }
  return { success: false, errors };
}

function normalizedOptionalText(value: string | null): string | null {
  return value?.trim() || null;
}

function sameIds(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const rightSet = new Set(right);
  return left.every((id) => rightSet.has(id));
}

export function buildProductEditPayload(
  original: ProductEditRecord,
  edited: UpdateProductInput,
): UpdateProductInput | null {
  const payload: UpdateProductInput = {};

  if (edited.name !== original.name) payload.name = edited.name;
  if (edited.slug !== original.slug) payload.slug = edited.slug;
  if (normalizedOptionalText(edited.shortDescription ?? null) !== normalizedOptionalText(original.shortDescription)) {
    payload.shortDescription = edited.shortDescription ?? null;
  }
  if (normalizedOptionalText(edited.description ?? null) !== normalizedOptionalText(original.description)) {
    payload.description = edited.description ?? null;
  }
  if (edited.price !== Number(original.price)) payload.price = edited.price;
  const originalCompareAtPrice = original.compareAtPrice === null ? null : Number(original.compareAtPrice);
  if (edited.compareAtPrice !== originalCompareAtPrice) payload.compareAtPrice = edited.compareAtPrice ?? null;
  if (edited.categoryId !== original.categoryId) payload.categoryId = edited.categoryId ?? null;
  if (edited.collectionIds && !sameIds(edited.collectionIds, original.collections.map((collection) => collection.id))) {
    payload.collectionIds = [...edited.collectionIds];
  }
  if (edited.status !== original.status) payload.status = edited.status;
  if (edited.isFeatured !== original.isFeatured) payload.isFeatured = edited.isFeatured;
  if (normalizedOptionalText(edited.seoTitle ?? null) !== normalizedOptionalText(original.seoTitle)) {
    payload.seoTitle = edited.seoTitle ?? null;
  }
  if (normalizedOptionalText(edited.seoDescription ?? null) !== normalizedOptionalText(original.seoDescription)) {
    payload.seoDescription = edited.seoDescription ?? null;
  }

  return Object.keys(payload).length ? payload : null;
}

export type ProductEditSubmitResult =
  | { kind: "updated"; product: ProductEditRecord }
  | { kind: "error"; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeUpdateError(status: number, body: unknown): string {
  const serverError = isRecord(body) && typeof body.error === "string" ? body.error : "";
  if (status === 401) return "Your session has expired. Sign in again and retry.";
  if (status === 403) return "You do not have permission to edit this product.";
  if (status === 404) return "Product not found. Return to the product list and reopen it.";
  if (status === 409) return "A product with a similar name already exists. Try a different name.";
  if (status === 400) {
    if (serverError === "Compare-at price must be greater than selling price.") return serverError;
    if (serverError === "The selected category does not exist.") return serverError;
    if (serverError === "One or more selected collections do not exist.") return serverError;
    return "Please review the product details and try again.";
  }
  return "We could not save this product. Please try again.";
}

export function createProductEditSubmitter(fetcher: typeof fetch = fetch) {
  let pending = false;

  return {
    submit(productId: string, payload: UpdateProductInput): Promise<ProductEditSubmitResult> | null {
      if (pending) return null;
      pending = true;
      return (async () => {
        try {
          const response = await fetcher("/api/admin/products/" + encodeURIComponent(productId), {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          let body: unknown = null;
          try {
            body = await response.json();
          } catch {
            body = null;
          }

          if (!response.ok) return { kind: "error", message: safeUpdateError(response.status, body) };
          if (!isRecord(body) || !isProductEditRecord(body.product) || body.product.id !== productId) {
            return { kind: "error", message: "The product update could not be confirmed. Refresh and try again." };
          }
          return { kind: "updated", product: body.product };
        } catch {
          return { kind: "error", message: "We could not reach the product service. Please try again." };
        } finally {
          pending = false;
        }
      })();
    },
  };
}

export { loadProductLookups };
