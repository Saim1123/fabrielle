import type { Prisma, PrismaClient } from "../app/generated/prisma/client";
import {
  isUniqueConstraintViolation,
  uniqueConflictMessage,
} from "./admin-product-handler.mts";
import { productDetailSelect } from "./admin-product-detail-handler.mts";
import { productIdSchema, updateProductSchema } from "./schemas/product.mts";

type AdminProductPatchHandlerDependencies = {
  requireAdmin: () => Promise<
    | { ok: true }
    | { ok: false; response: Response }
  >;
  prisma: Pick<PrismaClient, "$transaction">;
};

type ProductRouteContext = {
  params: Promise<{ id: string }>;
};

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

function hasPrismaErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

export function createAdminProductPatchHandler(
  dependencies: AdminProductPatchHandlerDependencies,
): (request: Request, context: ProductRouteContext) => Promise<Response> {
  return async function PATCH(
    request: Request,
    context: ProductRouteContext,
  ): Promise<Response> {
    try {
      const authorization = await dependencies.requireAdmin();
      if (!authorization.ok) return authorization.response;
    } catch {
      return errorResponse("Authorization check failed.", 500);
    }

    let params: { id: string };
    try {
      params = await context.params;
    } catch {
      return errorResponse("Unable to read product ID.", 500);
    }

    const parsedId = productIdSchema.safeParse(params.id);
    if (!parsedId.success) {
      return errorResponse("Invalid product ID.", 400);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Request body must contain valid JSON.", 400);
    }

    const parsedBody = updateProductSchema.safeParse(body);
    if (!parsedBody.success) {
      return Response.json(
        {
          error: "Invalid product data.",
          details: parsedBody.error.issues.map(({ code, message, path }) => ({
            code,
            message,
            path,
          })),
        },
        { status: 400 },
      );
    }

    const input = parsedBody.data;

    try {
      const result = await dependencies.prisma.$transaction(async (transaction) => {
        const currentProduct = await transaction.product.findUnique({
          where: { id: parsedId.data },
          select: { id: true, price: true, compareAtPrice: true },
        });

        if (!currentProduct) return { type: "not-found" as const };

        if (input.price !== undefined || input.compareAtPrice !== undefined) {
          const effectivePrice = input.price ?? Number(currentProduct.price);
          const effectiveCompareAtPrice =
            input.compareAtPrice === undefined
              ? currentProduct.compareAtPrice === null
                ? null
                : Number(currentProduct.compareAtPrice)
              : input.compareAtPrice;

          if (
            effectiveCompareAtPrice !== null &&
            effectiveCompareAtPrice <= effectivePrice
          ) {
            return {
              type: "invalid-data" as const,
              message: "Compare-at price must be greater than selling price.",
            };
          }
        }

        const data: Prisma.ProductUpdateInput = {};

        if (input.name !== undefined) data.name = input.name;
        if (input.slug !== undefined) data.slug = input.slug;
        if (input.description !== undefined) data.description = input.description;
        if (input.shortDescription !== undefined) {
          data.shortDescription = input.shortDescription;
        }
        if (input.price !== undefined) data.price = input.price;
        if (input.compareAtPrice !== undefined) {
          data.compareAtPrice = input.compareAtPrice;
        }
        if (input.status !== undefined) data.status = input.status;
        if (input.isFeatured !== undefined) data.isFeatured = input.isFeatured;
        if (input.seoTitle !== undefined) data.seoTitle = input.seoTitle;
        if (input.seoDescription !== undefined) {
          data.seoDescription = input.seoDescription;
        }

        if (input.categoryId === null) {
          data.category = { disconnect: true };
        } else if (input.categoryId !== undefined) {
          const category = await transaction.category.findUnique({
            where: { id: input.categoryId },
            select: { id: true },
          });

          if (!category) {
            return {
              type: "invalid-reference" as const,
              message: "The selected category does not exist.",
            };
          }

          data.category = { connect: { id: input.categoryId } };
        }

        if (input.collectionIds !== undefined) {
          const collections = await transaction.collection.findMany({
            where: { id: { in: input.collectionIds } },
            select: { id: true },
          });

          if (collections.length !== input.collectionIds.length) {
            return {
              type: "invalid-reference" as const,
              message: "One or more selected collections do not exist.",
            };
          }

          data.collections = {
            set: input.collectionIds.map((id) => ({ id })),
          };
        }

        if (input.slug !== undefined) {
          const matchingSlug = await transaction.product.findUnique({
            where: { slug: input.slug },
            select: { id: true },
          });

          if (matchingSlug && matchingSlug.id !== parsedId.data) {
            return { type: "conflict" as const };
          }
        }

        const product = await transaction.product.update({
          where: { id: parsedId.data },
          data,
          select: productDetailSelect,
        });

        return { type: "updated" as const, product };
      });

      if (result.type === "not-found") {
        return errorResponse("Product not found.", 404);
      }

      if (result.type === "invalid-data") {
        return errorResponse(result.message, 400);
      }

      if (result.type === "invalid-reference") {
        return errorResponse(result.message, 400);
      }

      if (result.type === "conflict") {
        return errorResponse("A product with this slug already exists.", 409);
      }

      return Response.json({ product: result.product });
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        return errorResponse(uniqueConflictMessage(error), 409);
      }

      if (hasPrismaErrorCode(error, "P2025")) {
        return errorResponse("Product or referenced record not found.", 404);
      }

      return errorResponse("Unable to update product.", 500);
    }
  };
}
