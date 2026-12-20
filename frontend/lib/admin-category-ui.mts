import {
  createCategorySchema,
  updateCategorySchema,
  type CreateCategoryInput,
  type UpdateCategoryInput,
} from "./schemas/category.mts";

export type AdminCategory = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  isActive: boolean;
  productCount: number;
};

export type AdminCategoryPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

export type AdminCategoryListQuery = {
  page: number;
  limit: number;
  search: string;
  status: "ALL" | "ACTIVE" | "INACTIVE";
};

export type AdminCategoryListResponse = {
  categories: AdminCategory[];
  pagination: AdminCategoryPagination;
};

export type CategoryListResult =
  | { kind: "loaded"; data: AdminCategoryListResponse }
  | { kind: "error"; message: string };

export type CategoryListViewState = "loading" | "error" | "empty" | "no-results" | "results";

export type CategoryFormValues = {
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
};

export type CategoryFormErrors = Record<string, string>;

export function slugifyCategoryName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildAdminCategoryListUrl(query: AdminCategoryListQuery): string {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  if (query.search.trim()) params.set("search", query.search.trim());
  if (query.status !== "ALL") params.set("isActive", String(query.status === "ACTIVE"));
  return "/api/admin/categories?" + params.toString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCategory(value: unknown): value is AdminCategory {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.slug === "string" &&
    (typeof value.description === "string" || value.description === null) &&
    (typeof value.imageUrl === "string" || value.imageUrl === null) &&
    typeof value.isActive === "boolean" &&
    typeof value.productCount === "number" &&
    Number.isInteger(value.productCount) &&
    value.productCount >= 0
  );
}

export function parseAdminCategoryListResponse(value: unknown): AdminCategoryListResponse | null {
  if (!isRecord(value) || !Array.isArray(value.categories) || !isRecord(value.pagination)) return null;
  const pagination = value.pagination;
  const numbers = [pagination.page, pagination.limit, pagination.total, pagination.totalPages];
  if (
    !numbers.every((item) => typeof item === "number" && Number.isInteger(item) && item >= 0) ||
    typeof pagination.hasNextPage !== "boolean" ||
    typeof pagination.hasPreviousPage !== "boolean" ||
    !value.categories.every(isCategory)
  ) {
    return null;
  }
  return {
    categories: value.categories,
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

export function getCategoryListViewState(input: {
  loading: boolean;
  error: string | null;
  total: number;
  search: string;
  status: AdminCategoryListQuery["status"];
}): CategoryListViewState {
  if (input.loading) return "loading";
  if (input.error) return "error";
  if (input.total > 0) return "results";
  return input.search.trim() || input.status !== "ALL" ? "no-results" : "empty";
}

function safeListError(status: number): string {
  if (status === 401) return "Your session has expired. Sign in again to manage categories.";
  if (status === 403) return "You do not have permission to manage categories.";
  if (status === 400) return "The category search or page selection is invalid.";
  return "Unable to load categories. Please try again.";
}

export async function loadAdminCategories(
  query: AdminCategoryListQuery,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<CategoryListResult> {
  try {
    const response = await fetcher(buildAdminCategoryListUrl(query), { signal });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (!response.ok) return { kind: "error", message: safeListError(response.status) };
    const data = parseAdminCategoryListResponse(body);
    return data
      ? { kind: "loaded", data }
      : { kind: "error", message: "Category data could not be read. Please try again." };
  } catch {
    return { kind: "error", message: "Unable to reach the category service. Please try again." };
  }
}

export function toCategoryFormValues(category?: AdminCategory): CategoryFormValues {
  return category
    ? {
        name: category.name,
        slug: category.slug,
        description: category.description ?? "",
        imageUrl: category.imageUrl ?? "",
        isActive: category.isActive,
      }
    : { name: "", slug: "", description: "", imageUrl: "", isActive: true };
}

function buildCategoryCandidate(values: CategoryFormValues) {
  return {
    name: values.name,
    slug: values.slug,
    description: values.description.trim() || null,
    imageUrl: values.imageUrl.trim() || null,
    isActive: values.isActive,
  };
}

export function validateCategoryForm(
  values: CategoryFormValues,
  mode: "create" | "update",
):
  | { success: true; data: CreateCategoryInput | UpdateCategoryInput }
  | { success: false; errors: CategoryFormErrors } {
  const candidate = buildCategoryCandidate(values);
  const parsed = mode === "create"
    ? createCategorySchema.safeParse(candidate)
    : updateCategorySchema.safeParse(candidate);
  if (parsed.success) return { success: true, data: parsed.data };

  const errors: CategoryFormErrors = {};
  for (const issue of parsed.error.issues) {
    const sourceField = issue.path.length ? String(issue.path[0]) : "form";
    const hiddenSlug = sourceField === "slug" && mode === "create";
    const field = hiddenSlug ? "name" : sourceField;
    let message = issue.message;
    if (hiddenSlug) message = "Choose a category name with letters or numbers.";
    else if (field === "name" && issue.code === "too_small") message = "Enter a category name.";
    else if (field === "slug" && issue.code === "too_small") message = "Enter a URL handle.";
    else if (field === "slug" && issue.code === "invalid_format") message = "Use lowercase letters and numbers separated by single hyphens.";
    else if (field === "imageUrl") message = "Enter a valid HTTP or HTTPS image URL, or leave it blank.";
    else if (field === "form") message = "Please review the category details.";
    if (hiddenSlug) errors.name ??= message;
    else if (field === "name" && issue.code === "too_small") errors.name = message;
    else errors[field] ??= message;
  }
  return { success: false, errors };
}

export function buildCategoryUpdatePayload(
  original: AdminCategory,
  edited: UpdateCategoryInput,
): UpdateCategoryInput | null {
  const payload: UpdateCategoryInput = {};
  if (edited.name !== original.name) payload.name = edited.name;
  if (edited.slug !== original.slug) payload.slug = edited.slug;
  if (edited.description !== undefined && edited.description !== (original.description?.trim() || null)) {
    payload.description = edited.description;
  }
  if (edited.imageUrl !== undefined && edited.imageUrl !== (original.imageUrl ?? null)) {
    payload.imageUrl = edited.imageUrl;
  }
  if (edited.isActive !== original.isActive) payload.isActive = edited.isActive;
  return Object.keys(payload).length ? payload : null;
}

export type CategoryMutationResult =
  | { kind: "success"; category: AdminCategory }
  | { kind: "deleted"; id: string }
  | { kind: "cancelled" }
  | { kind: "error"; message: string };

function safeMutationError(
  status: number,
  body: unknown,
  action: "create" | "update" | "delete",
): string {
  const serverError = isRecord(body) && typeof body.error === "string" ? body.error : "";
  if (status === 401) return "Your session has expired. Sign in again and retry.";
  if (status === 403) return "You do not have permission to manage categories.";
  if (status === 404) return "This category no longer exists. Refresh the list and try again.";
  if (status === 409) {
    if (serverError === "Cannot delete a category that has products.") {
      return "This category has products assigned to it. Reassign or remove those product references before deleting the category.";
    }
    if (action === "delete") return "The category changed while you were working. Refresh and try again.";
    return "A category with a similar name already exists. Try a different name.";
  }
  if (status === 400) return "Review the category name, description, and image URL.";
  return action === "create"
    ? "Unable to create category. Please try again."
    : action === "update"
      ? "Unable to update category. Please try again."
      : "Unable to delete category. Please try again.";
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function createAdminCategoryApi(fetcher: typeof fetch = fetch) {
  const pending = new Set<string>();

  function send(
    key: string,
    action: "create" | "update" | "delete",
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    payload?: CreateCategoryInput | UpdateCategoryInput,
  ): Promise<CategoryMutationResult> | null {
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
        if (!response.ok) {
          return { kind: "error", message: safeMutationError(response.status, body, action) };
        }
        if (action === "delete") {
          if (isRecord(body) && isRecord(body.category) && body.category.deleted === true && body.category.id === key.slice("delete:".length)) {
            return { kind: "deleted", id: body.category.id as string };
          }
          return { kind: "error", message: "The category deletion could not be confirmed. Refresh and try again." };
        }
        if (isRecord(body) && isCategory(body.category)) return { kind: "success", category: body.category };
        return { kind: "error", message: "The category change could not be confirmed. Refresh and try again." };
      } catch {
        return {
          kind: "error",
          message: action === "create"
            ? "Unable to reach the category service. Please try again."
            : action === "update"
              ? "Unable to update category. Please try again."
              : "Unable to delete category. Please try again.",
        };
      } finally {
        pending.delete(key);
      }
    })();
  }

  return {
    create(payload: CreateCategoryInput) {
      return send("create", "create", "/api/admin/categories", "POST", payload);
    },
    update(categoryId: string, payload: UpdateCategoryInput) {
      return send(
        "update:" + categoryId,
        "update",
        "/api/admin/categories/" + encodeURIComponent(categoryId),
        "PATCH",
        payload,
      );
    },
    delete(categoryId: string, confirmDelete: () => boolean): Promise<CategoryMutationResult> | { kind: "cancelled" } | null {
      const key = "delete:" + categoryId;
      if (pending.has(key)) return null;
      if (!confirmDelete()) return { kind: "cancelled" };
      return send(
        key,
        "delete",
        "/api/admin/categories/" + encodeURIComponent(categoryId),
        "DELETE",
      );
    },
  };
}
