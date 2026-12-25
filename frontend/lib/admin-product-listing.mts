export type AdminProductStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";
export type AdminProductSortField = "createdAt" | "updatedAt" | "name" | "price";
export type AdminProductSortOrder = "asc" | "desc";
export type AdminProductStatusFilter = "ALL" | AdminProductStatus;

export type AdminProductListQuery = {
  page: number;
  limit: number;
  search: string;
  status: AdminProductStatusFilter;
  sortBy?: AdminProductSortField;
  sortOrder?: AdminProductSortOrder;
  attention?: "images" | "stock";
};

export type AdminProductListItem = {
  id: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  price: number | string;
  compareAtPrice: number | string | null;
  status: AdminProductStatus;
  isFeatured: boolean;
  createdAt: string;
  updatedAt: string;
  primaryImage: { url: string; altText: string | null } | null;
  category: { id: string; name: string; slug: string } | null;
  collections: Array<{ id: string; name: string; slug: string }>;
  variantCount: number;
  skus?: string[];
  availableStock?: number;
};

export type AdminProductListPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

export type AdminProductListResponse = {
  products: AdminProductListItem[];
  statusCounts?: Partial<Record<AdminProductStatus, number>>;
  pagination: AdminProductListPagination;
};

export type ProductListViewState = "loading" | "error" | "empty" | "no-results" | "results";

export function buildAdminProductListUrl(query: AdminProductListQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    limit: String(query.limit),
  });
  const search = query.search.trim();

  if (search) params.set("search", search);
  if (query.status !== "ALL") params.set("status", query.status);
  if (query.sortBy) params.set("sortBy", query.sortBy);
  if (query.sortOrder) params.set("sortOrder", query.sortOrder);
  if (query.attention) params.set("attention", query.attention);

  return `/api/admin/products?${params.toString()}`;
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

function isStatus(value: unknown): value is AdminProductStatus {
  return value === "DRAFT" || value === "ACTIVE" || value === "ARCHIVED";
}

function isCategory(value: unknown): value is NonNullable<AdminProductListItem["category"]> {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.slug === "string"
  );
}

function isImage(value: unknown): value is NonNullable<AdminProductListItem["primaryImage"]> {
  return (
    isRecord(value) &&
    typeof value.url === "string" &&
    (typeof value.altText === "string" || value.altText === null)
  );
}

function isCollection(value: unknown): value is AdminProductListItem["collections"][number] {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.slug === "string"
  );
}

function isProduct(value: unknown): value is AdminProductListItem {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.slug === "string" &&
    (typeof value.shortDescription === "string" || value.shortDescription === null) &&
    isMoney(value.price) &&
    (isMoney(value.compareAtPrice) || value.compareAtPrice === null) &&
    isStatus(value.status) &&
    typeof value.isFeatured === "boolean" &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string" &&
    (isImage(value.primaryImage) || value.primaryImage === null) &&
    (isCategory(value.category) || value.category === null) &&
    Array.isArray(value.collections) &&
    value.collections.every(isCollection) &&
    typeof value.variantCount === "number" &&
    Number.isInteger(value.variantCount) &&
    value.variantCount >= 0
  );
}

export function parseAdminProductListResponse(value: unknown): AdminProductListResponse | null {
  if (!isRecord(value) || !Array.isArray(value.products) || !isRecord(value.pagination)) {
    return null;
  }

  const pagination = value.pagination;
  const paginationNumbers = [pagination.page, pagination.limit, pagination.total, pagination.totalPages];
  if (
    !paginationNumbers.every((number) => typeof number === "number" && Number.isInteger(number)) ||
    typeof pagination.hasNextPage !== "boolean" ||
    typeof pagination.hasPreviousPage !== "boolean" ||
    !value.products.every(isProduct)
  ) {
    return null;
  }

  return {
    products: value.products,
    statusCounts: isRecord(value.statusCounts) ? Object.fromEntries(
      Object.entries(value.statusCounts).filter(([key, count]) =>
        isStatus(key) && typeof count === "number" && Number.isInteger(count) && count >= 0),
    ) : undefined,
    pagination: {
      page: pagination.page as number,
      limit: pagination.limit as number,
      total: pagination.total as number,
      totalPages: pagination.totalPages as number,
      hasNextPage: pagination.hasNextPage,
      hasPreviousPage: pagination.hasPreviousPage,
    },
  };
}

export function getProductListViewState(input: {
  loading: boolean;
  error: string | null;
  total: number;
  search: string;
  status: AdminProductStatusFilter;
}): ProductListViewState {
  if (input.loading) return "loading";
  if (input.error) return "error";
  if (input.total > 0) return "results";
  return input.search.trim() || input.status !== "ALL" ? "no-results" : "empty";
}

export type ProductStatusAction = "archive" | "restore";
export type ProductStatusActionResult =
  | { ok: true; product: { id: string; status: AdminProductStatus } }
  | { ok: false; error: string };

function responseErrorMessage(value: unknown, fallback: string): string {
  return isRecord(value) && typeof value.error === "string" && value.error.trim()
    ? value.error
    : fallback;
}

export async function submitProductStatusAction(
  productId: string,
  action: ProductStatusAction,
  fetcher: typeof fetch = fetch,
): Promise<ProductStatusActionResult> {
  const endpoint = `/api/admin/products/${encodeURIComponent(productId)}/${action}`;
  const fallback = action === "archive" ? "Unable to archive product." : "Unable to restore product.";

  try {
    const response = await fetcher(endpoint, { method: "POST" });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }

    if (!response.ok) {
      return { ok: false, error: responseErrorMessage(body, fallback) };
    }

    if (!isRecord(body) || !isRecord(body.product)) {
      return { ok: false, error: "The product status could not be confirmed. Refresh and try again." };
    }

    const { id, status } = body.product;
    if (id !== productId || !isStatus(status)) {
      return { ok: false, error: "The product status could not be confirmed. Refresh and try again." };
    }

    return { ok: true, product: { id, status } };
  } catch {
    return { ok: false, error: fallback };
  }
}
