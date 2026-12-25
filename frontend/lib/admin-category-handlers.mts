import type { Prisma, PrismaClient } from "../app/generated/prisma/client";
import {
  categoryIdSchema,
  categoryListQuerySchema,
  createCategorySchema,
  updateCategorySchema,
} from "./schemas/category.mts";

type AdminCategoryHandlerDependencies = {
  requireAdmin: () => Promise<
    | { ok: true }
    | { ok: false; response: Response }
  >;
  prisma: Pick<PrismaClient, "$transaction">;
};

type CategoryRouteContext = {
  params: Promise<{ id: string }>;
};

export const categoryResponseSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  imageUrl: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { products: true } },
} satisfies Prisma.CategorySelect;

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

function validationErrorResponse(
  error: { issues: { code: string; message: string; path: PropertyKey[] }[] },
  message: string,
): Response {
  return Response.json(
    {
      error: message,
      details: error.issues.map(({ code, message: issueMessage, path }) => ({
        code,
        message: issueMessage,
        path,
      })),
    },
    { status: 400 },
  );
}

function hasPrismaErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

async function checkAdmin(
  dependencies: AdminCategoryHandlerDependencies,
): Promise<Response | null> {
  try {
    const authorization = await dependencies.requireAdmin();
    return authorization.ok
      ? null
      : authorization.response;
  } catch {
    return errorResponse("Authorization check failed.", 500);
  }
}

function categoryWithProductCount<T extends { _count: { products: number } }>(
  category: T,
) {
  const { _count, ...fields } = category;
  return { ...fields, productCount: _count.products };
}

export function createAdminCategoryPostHandler(
  dependencies: AdminCategoryHandlerDependencies,
): (request: Request) => Promise<Response> {
  return async function POST(request: Request): Promise<Response> {
    const authError = await checkAdmin(dependencies);
    if (authError) return authError;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Request body must contain valid JSON.", 400);
    }

    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error, "Invalid category data.");
    }

    try {
      const result = await dependencies.prisma.$transaction(async (transaction) => {
        const existing = await transaction.category.findUnique({
          where: { slug: parsed.data.slug },
          select: { id: true },
        });

        if (existing) return { type: "conflict" as const };

        const category = await transaction.category.create({
          data: {
            name: parsed.data.name,
            slug: parsed.data.slug,
            description: parsed.data.description ?? null,
            imageUrl: parsed.data.imageUrl ?? null,
            isActive: parsed.data.isActive,
          },
          select: categoryResponseSelect,
        });

        return { type: "created" as const, category };
      });

      if (result.type === "conflict") {
        return errorResponse("A category with this slug already exists.", 409);
      }

      return Response.json(
        { category: categoryWithProductCount(result.category) },
        { status: 201 },
      );
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2002")) {
        return errorResponse("A category with this slug already exists.", 409);
      }

      return errorResponse("Unable to create category.", 500);
    }
  };
}

export function createAdminCategoryListGetHandler(
  dependencies: AdminCategoryHandlerDependencies,
): (request: Request) => Promise<Response> {
  return async function GET(request: Request): Promise<Response> {
    const authError = await checkAdmin(dependencies);
    if (authError) return authError;

    const queryEntries = Array.from(new URL(request.url).searchParams.entries());
    const parameterCounts = new Map<string, number>();
    for (const [key] of queryEntries) {
      parameterCounts.set(key, (parameterCounts.get(key) ?? 0) + 1);
    }

    const duplicateParameterIssues = Array.from(parameterCounts)
      .filter(([, count]) => count > 1)
      .map(([key]) => ({
        code: "custom",
        message: "Query parameters must appear only once.",
        path: [key],
      }));

    if (duplicateParameterIssues.length > 0) {
      return Response.json(
        { error: "Invalid query parameters.", details: duplicateParameterIssues },
        { status: 400 },
      );
    }

    const parsed = categoryListQuerySchema.safeParse(
      Object.fromEntries(queryEntries),
    );
    if (!parsed.success) {
      return validationErrorResponse(parsed.error, "Invalid query parameters.");
    }

    const query = parsed.data;
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.CategoryWhereInput = {
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { slug: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    };

    try {
      const result = await dependencies.prisma.$transaction(async (transaction) => {
        const [categories, total] = await Promise.all([
          transaction.category.findMany({
            where,
            orderBy: [{ name: "asc" }, { id: "asc" }],
            skip,
            take: query.limit,
            select: categoryResponseSelect,
          }),
          transaction.category.count({ where }),
        ]);

        return { categories, total };
      });

      const totalPages = Math.ceil(result.total / query.limit);
      return Response.json({
        categories: result.categories.map(categoryWithProductCount),
        pagination: {
          page: query.page,
          limit: query.limit,
          total: result.total,
          totalPages,
          hasNextPage: query.page < totalPages,
          hasPreviousPage: query.page > 1 && result.total > 0,
        },
      });
    } catch {
      return errorResponse("Unable to list categories.", 500);
    }
  };
}

export function createAdminCategoryGetHandler(
  dependencies: AdminCategoryHandlerDependencies,
): (request: Request, context: CategoryRouteContext) => Promise<Response> {
  return async function GET(_request: Request, context: CategoryRouteContext): Promise<Response> {
    const authError = await checkAdmin(dependencies);
    if (authError) return authError;
    const { id } = await context.params;
    const parsedId = categoryIdSchema.safeParse(id);
    if (!parsedId.success) return validationErrorResponse(parsedId.error, "Invalid category id.");
    try {
      const category = await dependencies.prisma.$transaction((transaction) =>
        transaction.category.findUnique({ where: { id: parsedId.data }, select: categoryResponseSelect }),
      );
      if (!category) return errorResponse("Category not found.", 404);
      return Response.json({ category: categoryWithProductCount(category) });
    } catch {
      return errorResponse("Unable to load category.", 500);
    }
  };
}

export function createAdminCategoryPatchHandler(
  dependencies: AdminCategoryHandlerDependencies,
): (request: Request, context: CategoryRouteContext) => Promise<Response> {
  return async function PATCH(
    request: Request,
    context: CategoryRouteContext,
  ): Promise<Response> {
    const authError = await checkAdmin(dependencies);
    if (authError) return authError;

    let params: { id: string };
    try {
      params = await context.params;
    } catch {
      return errorResponse("Unable to read category ID.", 500);
    }

    const parsedId = categoryIdSchema.safeParse(params.id);
    if (!parsedId.success) return errorResponse("Invalid category ID.", 400);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Request body must contain valid JSON.", 400);
    }

    const parsedBody = updateCategorySchema.safeParse(body);
    if (!parsedBody.success) {
      return validationErrorResponse(parsedBody.error, "Invalid category data.");
    }

    try {
      const result = await dependencies.prisma.$transaction(async (transaction) => {
        const existing = await transaction.category.findUnique({
          where: { id: parsedId.data },
          select: { id: true },
        });

        if (!existing) return { type: "not-found" as const };

        if (parsedBody.data.slug !== undefined) {
          const matchingSlug = await transaction.category.findUnique({
            where: { slug: parsedBody.data.slug },
            select: { id: true },
          });

          if (matchingSlug && matchingSlug.id !== parsedId.data) {
            return { type: "conflict" as const };
          }
        }

        const category = await transaction.category.update({
          where: { id: parsedId.data },
          data: parsedBody.data,
          select: categoryResponseSelect,
        });

        return { type: "updated" as const, category };
      });

      if (result.type === "not-found") return errorResponse("Category not found.", 404);
      if (result.type === "conflict") {
        return errorResponse("A category with this slug already exists.", 409);
      }

      return Response.json({ category: categoryWithProductCount(result.category) });
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2002")) {
        return errorResponse("A category with this slug already exists.", 409);
      }

      if (hasPrismaErrorCode(error, "P2025")) {
        return errorResponse("Category not found.", 404);
      }

      return errorResponse("Unable to update category.", 500);
    }
  };
}

export function createAdminCategoryDeleteHandler(
  dependencies: AdminCategoryHandlerDependencies,
): (request: Request, context: CategoryRouteContext) => Promise<Response> {
  return async function DELETE(
    _request: Request,
    context: CategoryRouteContext,
  ): Promise<Response> {
    const authError = await checkAdmin(dependencies);
    if (authError) return authError;

    let params: { id: string };
    try {
      params = await context.params;
    } catch {
      return errorResponse("Unable to read category ID.", 500);
    }

    const parsedId = categoryIdSchema.safeParse(params.id);
    if (!parsedId.success) return errorResponse("Invalid category ID.", 400);

    try {
      const result = await dependencies.prisma.$transaction(
        async (transaction) => {
          const existing = await transaction.category.findUnique({
            where: { id: parsedId.data },
            select: {
              id: true,
              _count: { select: { products: true } },
            },
          });

          if (!existing) return { type: "not-found" as const };
          if (existing._count.products > 0) {
            return { type: "has-products" as const };
          }

          // Keep the product relation condition in the delete itself so a category
          // cannot be removed after acquiring a product reference mid-request.
          const deleted = await transaction.category.deleteMany({
            where: {
              id: parsedId.data,
              products: { none: {} },
            },
          });

          if (deleted.count !== 1) {
            return { type: "has-products" as const };
          }

          return { type: "deleted" as const, id: parsedId.data };
        },
        { isolationLevel: "Serializable" },
      );

      if (result.type === "not-found") return errorResponse("Category not found.", 404);
      if (result.type === "has-products") {
        return errorResponse("Cannot delete a category that has products.", 409);
      }

      return Response.json({ category: { id: result.id, deleted: true } });
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2034")) {
        return errorResponse("Category changed concurrently. Please retry.", 409);
      }

      if (hasPrismaErrorCode(error, "P2025")) {
        return errorResponse("Category not found.", 404);
      }

      return errorResponse("Unable to delete category.", 500);
    }
  };
}
