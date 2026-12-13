import {
  productImageSchema,
  updateProductImageSchema,
  type ProductImageInput,
  type UpdateProductImageInput,
} from "./schemas/product.mts";

export type ProductImageSummary = {
  id: string;
  url: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
};

export type ProductImagePageResult =
  | { kind: "loaded"; images: ProductImageSummary[] }
  | { kind: "error"; message: string };

export type ProductImageFormValues = {
  url: string;
  altText: string;
  sortOrder: string;
  isPrimary: boolean;
};

export type ProductImageFormErrors = Record<string, string>;

export function sortProductImages(images: ProductImageSummary[]): ProductImageSummary[] {
  return [...images].sort((left, right) =>
    left.sortOrder - right.sortOrder || left.id.localeCompare(right.id),
  );
}

export function getNextProductImageSortOrder(images: ProductImageSummary[]): number {
  return images.reduce((next, image) => Math.max(next, image.sortOrder + 1), 0);
}

export function getProductImagePageViewState(
  loading: boolean,
  result: ProductImagePageResult | null,
): "loading" | "error" | "empty" | "images" {
  if (loading || !result) return "loading";
  if (result.kind === "error") return "error";
  return result.images.length === 0 ? "empty" : "images";
}

export function getProductImagePreviewState(
  url: string,
  failed: boolean,
): "image" | "placeholder" {
  if (failed) return "placeholder";
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? "image"
      : "placeholder";
  } catch {
    return "placeholder";
  }
}

export function validateProductImageForm(
  values: ProductImageFormValues,
  mode: "create" | "update",
):
  | { success: true; data: ProductImageInput | UpdateProductImageInput }
  | { success: false; errors: ProductImageFormErrors } {
  const payload = {
    url: values.url.trim(),
    altText: values.altText.trim() || null,
    sortOrder: values.sortOrder.trim() ? Number(values.sortOrder) : Number.NaN,
    isPrimary: values.isPrimary,
  };
  const parsed = mode === "create"
    ? productImageSchema.safeParse(payload)
    : updateProductImageSchema.safeParse(payload);

  if (parsed.success) return { success: true, data: parsed.data };

  const errors: ProductImageFormErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path.length ? String(issue.path[0]) : "form";
    if (field === "url") errors.url ??= "Enter a valid HTTP or HTTPS image URL.";
    else if (field === "sortOrder") errors.sortOrder ??= "Display order must be a whole number of zero or more.";
    else if (field === "altText") errors.altText ??= "Alt text must be 500 characters or fewer.";
    else errors.form ??= "Review the image details.";
  }
  return { success: false, errors };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isImage(value: unknown): value is ProductImageSummary {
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

function errorForRead(status: number): string {
  if (status === 401) return "Your session has expired. Sign in again to manage images.";
  if (status === 403) return "You do not have permission to manage product images.";
  if (status === 404) return "Product not found. Return to the product list and reopen it.";
  if (status === 400) return "This product link is invalid.";
  return "Unable to load product images. Please try again.";
}

export async function loadProductImagePage(
  productId: string,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<ProductImagePageResult> {
  if (!productId.trim()) return { kind: "error", message: "Product ID is missing from this link." };

  try {
    const response = await fetcher("/api/admin/products/" + encodeURIComponent(productId), { signal });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (!response.ok) return { kind: "error", message: errorForRead(response.status) };
    if (!isRecord(body) || !isRecord(body.product) || !Array.isArray(body.product.images)) {
      return { kind: "error", message: "Product images could not be read. Please try again." };
    }
    if (!body.product.images.every(isImage)) {
      return { kind: "error", message: "Product images could not be read. Please try again." };
    }
    return { kind: "loaded", images: sortProductImages(body.product.images) };
  } catch {
    return { kind: "error", message: "Unable to reach the product service. Please try again." };
  }
}

export type ProductImageMutationResult =
  | { kind: "success"; image: ProductImageSummary | null }
  | { kind: "cancelled" }
  | { kind: "error"; message: string };

function errorForMutation(status: number, action: "add" | "update" | "delete", serverError: string): string {
  if (status === 401) return "Your session has expired. Sign in again and retry.";
  if (status === 403) return "You do not have permission to manage product images.";
  if (status === 404) {
    return serverError === "Product not found."
      ? "Product not found. Return to the product list and reopen it."
      : "This image is no longer available. Refresh and try again.";
  }
  if (status === 400) return "Check the image URL, alt text, and display order.";
  if (status === 409) return "Image data changed in another session. Refresh and try again.";
  return action === "add"
    ? "Unable to add image. Please try again."
    : action === "update"
      ? "Unable to update image. Please try again."
      : "Unable to delete image. Please try again.";
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function createProductImageApi(fetcher: typeof fetch = fetch) {
  const pending = new Set<string>();

  function send(
    productId: string,
    action: "add" | "update" | "delete",
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    payload?: ProductImageInput | UpdateProductImageInput,
  ): Promise<ProductImageMutationResult> | null {
    const lockKey = "product:" + productId;
    if (pending.has(lockKey)) return null;
    pending.add(lockKey);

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
        if (!response.ok) {
          const serverError = isRecord(body) && typeof body.error === "string" ? body.error : "";
          return { kind: "error", message: errorForMutation(response.status, action, serverError) };
        }

        if (action === "delete") {
          if (isRecord(body) && isRecord(body.image) && typeof body.image.id === "string") {
            return { kind: "success", image: null };
          }
          return { kind: "error", message: "The deletion could not be confirmed. Refresh and try again." };
        }

        if (isRecord(body) && isImage(body.image)) return { kind: "success", image: body.image };
        return { kind: "error", message: "The image change could not be confirmed. Refresh and try again." };
      } catch {
        return {
          kind: "error",
          message: action === "add"
            ? "Unable to reach the product service. Please try again."
            : action === "update"
              ? "Unable to update image. Please try again."
              : "Unable to delete image. Please try again.",
        };
      } finally {
        pending.delete(lockKey);
      }
    })();
  }

  return {
    add(productId: string, payload: ProductImageInput) {
      return send(
        productId,
        "add",
        "/api/admin/products/" + encodeURIComponent(productId) + "/images",
        "POST",
        payload,
      );
    },
    update(productId: string, imageId: string, payload: UpdateProductImageInput) {
      return send(
        productId,
        "update",
        "/api/admin/products/" + encodeURIComponent(productId) + "/images/" + encodeURIComponent(imageId),
        "PATCH",
        payload,
      );
    },
    delete(
      productId: string,
      imageId: string,
      confirmDelete: () => boolean,
    ): Promise<ProductImageMutationResult> | { kind: "cancelled" } | null {
      if (pending.has("product:" + productId)) return null;
      if (!confirmDelete()) return { kind: "cancelled" };
      return send(
        productId,
        "delete",
        "/api/admin/products/" + encodeURIComponent(productId) + "/images/" + encodeURIComponent(imageId),
        "DELETE",
      );
    },
  };
}
