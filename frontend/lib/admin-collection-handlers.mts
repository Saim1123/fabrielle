import type { Prisma, PrismaClient } from "../app/generated/prisma/client";
import {
  collectionIdSchema,
  collectionListQuerySchema,
  createCollectionSchema,
  updateCollectionSchema,
} from "./schemas/collection.mts";

type AdminCollectionHandlerDependencies = {
  requireAdmin: () => Promise<
    | { ok: true }
    | { ok: false; response: Response }
  >;
  prisma: Pick<PrismaClient, "$transaction">;
};

type CollectionRouteContext = {
  params: Promise<{ id: string }>;
};

export const collectionResponseSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  imageUrl: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { products: true } },
} satisfies Prisma.CollectionSelect;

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
  dependencies: AdminCollectionHandlerDependencies,
): Promise<Response | null> {
  try {
    const authorization = await dependencies.requireAdmin();
    return authorization.ok ? null : authorization.response;
  } catch {
    return errorResponse("Authorization check failed.", 500);
  }
}

function collectionWithProductCount<
  T extends { _count: { products: number } },
>(collection: T) {
  const { _count, ...fields } = collection;
  return { ...fields, productCount: _count.products };
}

export function createAdminCollectionPostHandler(
  dependencies: AdminCollectionHandlerDependencies,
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

    const parsed = createCollectionSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error, "Invalid collection data.");
    }

    try {
      const result = await dependencies.prisma.$transaction(async (transaction) => {
        const existing = await transaction.collection.findUnique({
          where: { slug: parsed.data.slug },
          select: { id: true },
        });

        if (existing) return { type: "conflict" as const };

        const collection = await transaction.collection.create({
          data: {
            name: parsed.data.name,
            slug: parsed.data.slug,
            description: parsed.data.description ?? null,
            imageUrl: parsed.data.imageUrl ?? null,
            isActive: parsed.data.isActive,
          },
          select: collectionResponseSelect,
        });

        return { type: "created" as const, collection };
      });

      if (result.type === "conflict") {
        return errorResponse("A collection with this slug already exists.", 409);
      }

      return Response.json(
        { collection: collectionWithProductCount(result.collection) },
        { status: 201 },
      );
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2002")) {
        return errorResponse("A collection with this slug already exists.", 409);
      }

      return errorResponse("Unable to create collection.", 500);
    }
  };
}

export function createAdminCollectionListGetHandler(
  dependencies: AdminCollectionHandlerDependencies,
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

    const parsed = collectionListQuerySchema.safeParse(
      Object.fromEntries(queryEntries),
    );
    if (!parsed.success) {
      return validationErrorResponse(parsed.error, "Invalid query parameters.");
    }

    const query = parsed.data;
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.CollectionWhereInput = {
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
        const [collections, total] = await Promise.all([
          transaction.collection.findMany({
            where,
            orderBy: [{ name: "asc" }, { id: "asc" }],
            skip,
            take: query.limit,
            select: collectionResponseSelect,
          }),
          transaction.collection.count({ where }),
        ]);

        return { collections, total };
      });

      const totalPages = Math.ceil(result.total / query.limit);
      return Response.json({
        collections: result.collections.map(collectionWithProductCount),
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
      return errorResponse("Unable to list collections.", 500);
    }
  };
}

export function createAdminCollectionGetHandler(
  dependencies: AdminCollectionHandlerDependencies,
): (request: Request, context: CollectionRouteContext) => Promise<Response> {
  return async function GET(_request: Request, context: CollectionRouteContext): Promise<Response> {
    const authError = await checkAdmin(dependencies);
    if (authError) return authError;
    const { id } = await context.params;
    const parsedId = collectionIdSchema.safeParse(id);
    if (!parsedId.success) return validationErrorResponse(parsedId.error, "Invalid collection id.");
    try {
      const collection = await dependencies.prisma.$transaction((transaction) =>
        transaction.collection.findUnique({ where: { id: parsedId.data }, select: collectionResponseSelect }),
      );
      if (!collection) return errorResponse("Collection not found.", 404);
      return Response.json({ collection: collectionWithProductCount(collection) });
    } catch {
      return errorResponse("Unable to load collection.", 500);
    }
  };
}

export function createAdminCollectionPatchHandler(
  dependencies: AdminCollectionHandlerDependencies,
): (request: Request, context: CollectionRouteContext) => Promise<Response> {
  return async function PATCH(
    request: Request,
    context: CollectionRouteContext,
  ): Promise<Response> {
    const authError = await checkAdmin(dependencies);
    if (authError) return authError;

    let params: { id: string };
    try {
      params = await context.params;
    } catch {
      return errorResponse("Unable to read collection ID.", 500);
    }

    const parsedId = collectionIdSchema.safeParse(params.id);
    if (!parsedId.success) return errorResponse("Invalid collection ID.", 400);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Request body must contain valid JSON.", 400);
    }

    const parsedBody = updateCollectionSchema.safeParse(body);
    if (!parsedBody.success) {
      return validationErrorResponse(parsedBody.error, "Invalid collection data.");
    }

    try {
      const result = await dependencies.prisma.$transaction(async (transaction) => {
        const existing = await transaction.collection.findUnique({
          where: { id: parsedId.data },
          select: { id: true },
        });

        if (!existing) return { type: "not-found" as const };

        if (parsedBody.data.slug !== undefined) {
          const matchingSlug = await transaction.collection.findUnique({
            where: { slug: parsedBody.data.slug },
            select: { id: true },
          });

          if (matchingSlug && matchingSlug.id !== parsedId.data) {
            return { type: "conflict" as const };
          }
        }

        const collection = await transaction.collection.update({
          where: { id: parsedId.data },
          data: parsedBody.data,
          select: collectionResponseSelect,
        });

        return { type: "updated" as const, collection };
      });

      if (result.type === "not-found") return errorResponse("Collection not found.", 404);
      if (result.type === "conflict") {
        return errorResponse("A collection with this slug already exists.", 409);
      }

      return Response.json({ collection: collectionWithProductCount(result.collection) });
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2002")) {
        return errorResponse("A collection with this slug already exists.", 409);
      }

      if (hasPrismaErrorCode(error, "P2025")) {
        return errorResponse("Collection not found.", 404);
      }

      return errorResponse("Unable to update collection.", 500);
    }
  };
}

export function createAdminCollectionDeleteHandler(
  dependencies: AdminCollectionHandlerDependencies,
): (request: Request, context: CollectionRouteContext) => Promise<Response> {
  return async function DELETE(
    _request: Request,
    context: CollectionRouteContext,
  ): Promise<Response> {
    const authError = await checkAdmin(dependencies);
    if (authError) return authError;

    let params: { id: string };
    try {
      params = await context.params;
    } catch {
      return errorResponse("Unable to read collection ID.", 500);
    }

    const parsedId = collectionIdSchema.safeParse(params.id);
    if (!parsedId.success) return errorResponse("Invalid collection ID.", 400);

    try {
      const result = await dependencies.prisma.$transaction(async (transaction) => {
        const deleted = await transaction.collection.deleteMany({
          where: { id: parsedId.data },
        });

        return deleted.count === 1;
      });

      if (!result) return errorResponse("Collection not found.", 404);

      return Response.json({ collection: { id: parsedId.data, deleted: true } });
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2003")) {
        return errorResponse("Collection is still referenced and cannot be deleted.", 409);
      }

      return errorResponse("Unable to delete collection.", 500);
    }
  };
}
