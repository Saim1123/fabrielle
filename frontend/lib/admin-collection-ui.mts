import {
  createCollectionSchema,
  updateCollectionSchema,
  type CreateCollectionInput,
  type UpdateCollectionInput,
} from "./schemas/collection.mts";

export type AdminCollection = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  isActive: boolean;
  productCount: number;
};

export type AdminCollectionPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

export type AdminCollectionListQuery = {
  page: number;
  limit: number;
  search: string;
  status: "ALL" | "ACTIVE" | "INACTIVE";
};

export type AdminCollectionListResponse = {
  collections: AdminCollection[];
  pagination: AdminCollectionPagination;
};

export type CollectionListResult =
  | { kind: "loaded"; data: AdminCollectionListResponse }
  | { kind: "error"; message: string };

export type CollectionListViewState = "loading" | "error" | "empty" | "no-results" | "results";

export type CollectionFormValues = {
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
};

export type CollectionFormErrors = Record<string, string>;

export function slugifyCollectionName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildAdminCollectionListUrl(query: AdminCollectionListQuery): string {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  if (query.search.trim()) params.set("search", query.search.trim());
  if (query.status !== "ALL") params.set("isActive", String(query.status === "ACTIVE"));
  return "/api/admin/collections?" + params.toString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCollection(value: unknown): value is AdminCollection {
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

export function parseAdminCollectionListResponse(value: unknown): AdminCollectionListResponse | null {
  if (!isRecord(value) || !Array.isArray(value.collections) || !isRecord(value.pagination)) return null;
  const pagination = value.pagination;
  const numbers = [pagination.page, pagination.limit, pagination.total, pagination.totalPages];
  if (
    !numbers.every((item) => typeof item === "number" && Number.isInteger(item) && item >= 0) ||
    typeof pagination.hasNextPage !== "boolean" ||
    typeof pagination.hasPreviousPage !== "boolean" ||
    !value.collections.every(isCollection)
  ) {
    return null;
  }
  return {
    collections: value.collections,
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

export function getCollectionListViewState(input: {
  loading: boolean;
  error: string | null;
  total: number;
  search: string;
  status: AdminCollectionListQuery["status"];
}): CollectionListViewState {
  if (input.loading) return "loading";
  if (input.error) return "error";
  if (input.total > 0) return "results";
  return input.search.trim() || input.status !== "ALL" ? "no-results" : "empty";
}

function safeListError(status: number): string {
  if (status === 401) return "Your session has expired. Sign in again to manage collections.";
  if (status === 403) return "You do not have permission to manage collections.";
  if (status === 400) return "The collection search or page selection is invalid.";
  return "Unable to load collections. Please try again.";
}

export async function loadAdminCollections(
  query: AdminCollectionListQuery,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<CollectionListResult> {
  try {
    const response = await fetcher(buildAdminCollectionListUrl(query), { signal });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (!response.ok) return { kind: "error", message: safeListError(response.status) };
    const data = parseAdminCollectionListResponse(body);
    return data
      ? { kind: "loaded", data }
      : { kind: "error", message: "Collection data could not be read. Please try again." };
  } catch {
    return { kind: "error", message: "Unable to reach the collection service. Please try again." };
  }
}

export function toCollectionFormValues(collection?: AdminCollection): CollectionFormValues {
  return collection
    ? {
        name: collection.name,
        slug: collection.slug,
        description: collection.description ?? "",
        imageUrl: collection.imageUrl ?? "",
        isActive: collection.isActive,
      }
    : { name: "", slug: "", description: "", imageUrl: "", isActive: true };
}

function buildCollectionCandidate(values: CollectionFormValues) {
  return {
    name: values.name,
    slug: values.slug,
    description: values.description.trim() || null,
    imageUrl: values.imageUrl.trim() || null,
    isActive: values.isActive,
  };
}

export function validateCollectionForm(
  values: CollectionFormValues,
  mode: "create" | "update",
):
  | { success: true; data: CreateCollectionInput | UpdateCollectionInput }
  | { success: false; errors: CollectionFormErrors } {
  const candidate = buildCollectionCandidate(values);
  const parsed = mode === "create"
    ? createCollectionSchema.safeParse(candidate)
    : updateCollectionSchema.safeParse(candidate);
  if (parsed.success) return { success: true, data: parsed.data };

  const errors: CollectionFormErrors = {};
  for (const issue of parsed.error.issues) {
    const sourceField = issue.path.length ? String(issue.path[0]) : "form";
    const hiddenSlug = sourceField === "slug" && mode === "create";
    const field = hiddenSlug ? "name" : sourceField;
    let message = issue.message;
    if (hiddenSlug) message = "Choose a collection name with letters or numbers.";
    else if (field === "name" && issue.code === "too_small") message = "Enter a collection name.";
    else if (field === "slug" && issue.code === "too_small") message = "Enter a URL handle.";
    else if (field === "slug" && issue.code === "invalid_format") message = "Use lowercase letters and numbers separated by single hyphens.";
    else if (field === "imageUrl") message = "Enter a valid HTTP or HTTPS image URL, or leave it blank.";
    else if (field === "form") message = "Please review the collection details.";
    if (hiddenSlug) errors.name ??= message;
    else if (field === "name" && issue.code === "too_small") errors.name = message;
    else errors[field] ??= message;
  }
  return { success: false, errors };
}

export function buildCollectionUpdatePayload(
  original: AdminCollection,
  edited: UpdateCollectionInput,
): UpdateCollectionInput | null {
  const payload: UpdateCollectionInput = {};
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

export type CollectionMutationResult =
  | { kind: "success"; collection: AdminCollection }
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
  if (status === 403) return "You do not have permission to manage collections.";
  if (status === 404) return "This collection no longer exists. Refresh the list and try again.";
  if (status === 409) {
    if (serverError === "Collection is still referenced and cannot be deleted.") {
      return "This collection could not be removed because a relationship is still in use. Its products were not deleted.";
    }
    if (action === "delete") return "The collection changed while you were working. Refresh and try again.";
    return "A collection with a similar name already exists. Try a different name.";
  }
  if (status === 400) return "Review the collection name, description, and image URL.";
  return action === "create"
    ? "Unable to create collection. Please try again."
    : action === "update"
      ? "Unable to update collection. Please try again."
      : "Unable to delete collection. Please try again.";
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function createAdminCollectionApi(fetcher: typeof fetch = fetch) {
  const pending = new Set<string>();

  function send(
    key: string,
    action: "create" | "update" | "delete",
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    payload?: CreateCollectionInput | UpdateCollectionInput,
  ): Promise<CollectionMutationResult> | null {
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
          if (isRecord(body) && isRecord(body.collection) && body.collection.deleted === true && body.collection.id === key.slice("delete:".length)) {
            return { kind: "deleted", id: body.collection.id as string };
          }
          return { kind: "error", message: "The collection deletion could not be confirmed. Refresh and try again." };
        }
        if (isRecord(body) && isCollection(body.collection)) {
          return { kind: "success", collection: body.collection };
        }
        return { kind: "error", message: "The collection change could not be confirmed. Refresh and try again." };
      } catch {
        return {
          kind: "error",
          message: action === "create"
            ? "Unable to reach the collection service. Please try again."
            : action === "update"
              ? "Unable to update collection. Please try again."
              : "Unable to delete collection. Please try again.",
        };
      } finally {
        pending.delete(key);
      }
    })();
  }

  return {
    create(payload: CreateCollectionInput) {
      return send("create", "create", "/api/admin/collections", "POST", payload);
    },
    update(collectionId: string, payload: UpdateCollectionInput) {
      return send(
        "update:" + collectionId,
        "update",
        "/api/admin/collections/" + encodeURIComponent(collectionId),
        "PATCH",
        payload,
      );
    },
    delete(collectionId: string, confirmDelete: () => boolean): Promise<CollectionMutationResult> | { kind: "cancelled" } | null {
      const key = "delete:" + collectionId;
      if (pending.has(key)) return null;
      if (!confirmDelete()) return { kind: "cancelled" };
      return send(
        key,
        "delete",
        "/api/admin/collections/" + encodeURIComponent(collectionId),
        "DELETE",
      );
    },
  };
}
