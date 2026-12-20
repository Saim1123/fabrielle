import {
  createProductSchema,
  type CreateProductInput,
  type ProductStatusInput,
} from "./schemas/product.mts";

export type ProductCreateFormValues = {
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  price: string;
  compareAtPrice: string;
  status: Extract<ProductStatusInput, "DRAFT" | "ACTIVE">;
  isFeatured: boolean;
  categoryId: string;
  collectionIds: string[];
  seoTitle: string;
  seoDescription: string;
};

export type ProductCreateFormErrors = Record<string, string>;

export type ProductCreateValidation =
  | { success: true; data: CreateProductInput }
  | { success: false; errors: ProductCreateFormErrors };

export type ProductLookupOption = { id: string; name: string; slug: string };

export type ProductLookupState =
  | { status: "success"; options: ProductLookupOption[] }
  | { status: "error"; options: [] };

export type ProductLookups = {
  categories: ProductLookupState;
  collections: ProductLookupState;
};

export const emptyProductLookups: ProductLookups = {
  categories: { status: "success", options: [] },
  collections: { status: "success", options: [] },
};

export function slugifyProductName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function numberFromInput(value: string): number {
  return value.trim() ? Number(value) : Number.NaN;
}

export function buildProductCreatePayload(values: ProductCreateFormValues): Record<string, unknown> {
  return {
    name: values.name,
    slug: values.slug,
    shortDescription: values.shortDescription.trim() || null,
    description: values.description.trim() || null,
    price: numberFromInput(values.price),
    compareAtPrice: values.compareAtPrice.trim() ? numberFromInput(values.compareAtPrice) : null,
    status: values.status,
    isFeatured: values.isFeatured,
    categoryId: values.categoryId || null,
    collectionIds: [...values.collectionIds],
    seoTitle: values.seoTitle.trim() || null,
    seoDescription: values.seoDescription.trim() || null,
  };
}

export function validateProductCreateForm(values: ProductCreateFormValues): ProductCreateValidation {
  const parsed = createProductSchema.safeParse(buildProductCreatePayload(values));
  if (parsed.success) return { success: true, data: parsed.data };

  const errors: ProductCreateFormErrors = {};
  for (const issue of parsed.error.issues) {
    const sourceField = issue.path.length > 0 ? String(issue.path[0]) : "form";
    const field = sourceField === "slug" ? "name" : sourceField;
    let message = issue.message;

    if (sourceField === "slug") message = "Choose a product name with letters or numbers.";
    else if (issue.code === "too_small" && field === "name") message = "Enter a product name.";
    else if (issue.code === "invalid_type" && field === "price") message = "Enter a valid base price.";
    else if (issue.code === "too_small" && field === "price") message = "Base price cannot be negative.";
    else if (issue.code === "invalid_type" && field === "compareAtPrice") message = "Enter a valid compare-at price.";
    else if (issue.code === "too_small" && field === "compareAtPrice") message = "Compare-at price cannot be negative.";
    else if (issue.code === "too_big" && field === "name") message = "Product name must be 200 characters or fewer.";
    else if (issue.code === "too_big" && field === "shortDescription") message = "Short description must be 500 characters or fewer.";
    else if (issue.code === "too_big" && field === "description") message = "Description must be 10,000 characters or fewer.";
    else if (issue.code === "too_big" && field === "seoTitle") message = "SEO title must be 70 characters or fewer.";
    else if (issue.code === "too_big" && field === "seoDescription") message = "SEO description must be 160 characters or fewer.";
    else if (field === "form") message = "Please review the product details.";

    if (sourceField === "slug") errors.name ??= message;
    else if (field === "name" && issue.code === "too_small") errors.name = message;
    else errors[field] ??= message;
  }

  return { success: false, errors };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type LookupPage = {
  options: ProductLookupOption[];
  totalPages: number;
};

function parseLookupPage(value: unknown, key: "categories" | "collections"): LookupPage | null {
  if (!isRecord(value) || !Array.isArray(value[key]) || !isRecord(value.pagination)) return null;

  const options = value[key];
  const totalPages = value.pagination.totalPages;
  if (typeof totalPages !== "number" || !Number.isInteger(totalPages) || totalPages < 0) return null;
  if (
    !options.every(
      (option) =>
        isRecord(option) &&
        typeof option.id === "string" &&
        typeof option.name === "string" &&
        typeof option.slug === "string",
    )
  ) {
    return null;
  }

  return { options: options as ProductLookupOption[], totalPages };
}

async function readLookupPage(
  endpoint: string,
  key: "categories" | "collections",
  page: number,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<LookupPage> {
  const params = new URLSearchParams({ page: String(page), limit: "100" });
  const response = await fetcher(`${endpoint}?${params.toString()}`, { signal });
  if (!response.ok) throw new Error("Lookup request failed");

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error("Lookup response was invalid");
  }

  const parsed = parseLookupPage(body, key);
  if (!parsed) throw new Error("Lookup response was invalid");
  return parsed;
}

async function loadLookup(
  endpoint: string,
  key: "categories" | "collections",
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<ProductLookupOption[]> {
  const firstPage = await readLookupPage(endpoint, key, 1, fetcher, signal);
  if (firstPage.totalPages <= 1) return firstPage.options;

  const remainingPages = await Promise.all(
    Array.from({ length: firstPage.totalPages - 1 }, (_, index) =>
      readLookupPage(endpoint, key, index + 2, fetcher, signal),
    ),
  );

  return [firstPage, ...remainingPages].flatMap((result) => result.options);
}

export async function loadProductLookups(
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<ProductLookups> {
  const [categories, collections] = await Promise.all([
    loadLookup("/api/admin/categories", "categories", fetcher, signal)
      .then((options): ProductLookupState => ({ status: "success", options }))
      .catch((): ProductLookupState => ({ status: "error", options: [] })),
    loadLookup("/api/admin/collections", "collections", fetcher, signal)
      .then((options): ProductLookupState => ({ status: "success", options }))
      .catch((): ProductLookupState => ({ status: "error", options: [] })),
  ]);

  return { categories, collections };
}

export type ProductCreateResult =
  | { kind: "created"; id: string; slug: string }
  | { kind: "error"; message: string };

function safeCreateError(status: number, body: unknown): string {
  let serverError: string | null = null;
  if (isRecord(body) && typeof body.error === "string") serverError = body.error;

  if (status === 409) return "A product with a similar name already exists. Try a different name.";
  if (status === 401) return "Your session has expired. Sign in again and retry.";
  if (status === 403) return "You do not have permission to create products.";
  if (status === 400) {
    if (serverError === "The selected category does not exist.") return serverError;
    if (serverError === "One or more selected collections do not exist.") return serverError;
    return "Please review the product details and try again.";
  }

  return "We could not save this product. Please try again.";
}

export function createProductSubmitter(fetcher: typeof fetch = fetch) {
  let pending = false;

  return {
    submit(payload: CreateProductInput): Promise<ProductCreateResult> | null {
      if (pending) return null;
      pending = true;

      return (async () => {
        try {
          const response = await fetcher("/api/admin/products", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

          let body: unknown = null;
          try {
            body = await response.json();
          } catch {
            body = null;
          }

          if (!response.ok) return { kind: "error", message: safeCreateError(response.status, body) };
          if (response.status !== 201 || !isRecord(body) || !isRecord(body.product)) {
            return { kind: "error", message: "The product could not be confirmed. Refresh the page and try again." };
          }

          const { id, slug } = body.product;
          if (typeof id !== "string" || typeof slug !== "string") {
            return { kind: "error", message: "The product could not be confirmed. Refresh the page and try again." };
          }

          return { kind: "created", id, slug };
        } catch {
          return { kind: "error", message: "We could not reach the product service. Please try again." };
        } finally {
          pending = false;
        }
      })();
    },
  };
}
