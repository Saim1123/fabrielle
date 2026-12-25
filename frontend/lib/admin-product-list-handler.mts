import type { Prisma, PrismaClient } from "../app/generated/prisma/client";
import { productListQuerySchema } from "./schemas/product.mts";

type AdminProductListHandlerDependencies = {
  requireAdmin: () => Promise<
    | { ok: true }
    | { ok: false; response: Response }
  >;
  prisma: Pick<PrismaClient, "$transaction" | "productVariant">;
};

const productListSelect = {
  id: true,
  name: true,
  slug: true,
  shortDescription: true,
  price: true,
  compareAtPrice: true,
  status: true,
  isFeatured: true,
  createdAt: true,
  updatedAt: true,
  images: {
    where: { isPrimary: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    take: 1,
    select: { url: true, altText: true },
  },
  category: { select: { id: true, name: true, slug: true } },
  collections: { select: { id: true, name: true, slug: true } },
  variants: { select: { sku: true, stockOnHand: true, stockReserved: true, isAvailable: true } },
  _count: { select: { variants: true } },
} satisfies Prisma.ProductSelect;

function invalidQueryResponse(issues: { code: string; message: string; path: PropertyKey[] }[]): Response {
  return Response.json(
    {
      error: "Invalid query parameters.",
      details: issues.map(({ code, message, path }) => ({ code, message, path })),
    },
    { status: 400 },
  );
}

function productOrderBy(
  sortBy: "createdAt" | "updatedAt" | "name" | "price",
  sortOrder: "asc" | "desc",
): Prisma.ProductOrderByWithRelationInput[] {
  let primaryOrder: Prisma.ProductOrderByWithRelationInput;

  switch (sortBy) {
    case "updatedAt":
      primaryOrder = { updatedAt: sortOrder };
      break;
    case "name":
      primaryOrder = { name: sortOrder };
      break;
    case "price":
      primaryOrder = { price: sortOrder };
      break;
    default:
      primaryOrder = { createdAt: sortOrder };
  }

  return [primaryOrder, { id: "asc" }];
}

export function createAdminProductListGetHandler(
  dependencies: AdminProductListHandlerDependencies,
): (request: Request) => Promise<Response> {
  return async function GET(request: Request): Promise<Response> {
    try {
      const authorization = await dependencies.requireAdmin();
      if (!authorization.ok) return authorization.response;
    } catch {
      return Response.json({ error: "Authorization check failed." }, { status: 500 });
    }

    const url = new URL(request.url);
    const queryEntries = Array.from(url.searchParams.entries());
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
      return invalidQueryResponse(duplicateParameterIssues);
    }

    const rawQuery = Object.fromEntries(queryEntries);
    const parsed = productListQuerySchema.safeParse(rawQuery);

    if (!parsed.success) {
      return invalidQueryResponse(
        parsed.error.issues.map(({ code, message, path }) => ({
          code,
          message,
          path,
        })),
      );
    }

    const query = parsed.data;
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.ProductWhereInput = {
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { slug: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.attention === "images" ? { images: { none: {} } } : {}),
      ...(query.attention === "stock" ? {
        variants: { none: { isAvailable: true, stockOnHand: { gt: dependencies.prisma.productVariant.fields.stockReserved } } },
      } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.collectionId
        ? { collections: { some: { id: query.collectionId } } }
        : {}),
      ...(query.featured !== undefined ? { isFeatured: query.featured } : {}),
    };

    try {
      const result = await dependencies.prisma.$transaction(async (transaction) => {
        const [products, total, statusCounts] = await Promise.all([
          transaction.product.findMany({
            where,
            orderBy: productOrderBy(query.sortBy, query.sortOrder),
            skip,
            take: query.limit,
            select: productListSelect,
          }),
          transaction.product.count({ where }),
          transaction.product.groupBy({
            by: ["status"],
            where: { ...where, status: undefined },
            _count: { _all: true },
          }),
        ]);

        return { products, total, statusCounts };
      });

      const totalPages = Math.ceil(result.total / query.limit);
      return Response.json({
        statusCounts: Object.fromEntries(result.statusCounts.map((item) => [item.status, item._count._all])),
        products: result.products.map(({ images, _count, variants, ...product }) => ({
          ...product,
          primaryImage: images[0] ?? null,
          variantCount: _count.variants,
          skus: variants.map((variant) => variant.sku),
          availableStock: variants.reduce((total, variant) =>
            total + (variant.isAvailable ? Math.max(0, variant.stockOnHand - variant.stockReserved) : 0), 0),
        })),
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
      return Response.json({ error: "Unable to list products." }, { status: 500 });
    }
  };
}
