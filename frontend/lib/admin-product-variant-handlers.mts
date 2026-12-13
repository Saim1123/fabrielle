import type { Prisma, PrismaClient } from "../app/generated/prisma/client";
import {
  createProductVariantSchema,
  productIdSchema,
  updateProductVariantSchema,
} from "./schemas/product.mts";

type AdminVariantHandlerDependencies = {
  requireAdmin: () => Promise<
    | { ok: true }
    | { ok: false; response: Response }
  >;
  prisma: Pick<PrismaClient, "$transaction">;
};

type ProductRouteContext = {
  params: Promise<{ id: string }>;
};

type ProductVariantRouteContext = {
  params: Promise<{ id: string; variantId: string }>;
};

export const productVariantResponseSelect = {
  id: true,
  sku: true,
  sizeType: true,
  sizeLabel: true,
  priceOverride: true,
  stockOnHand: true,
  stockReserved: true,
  isAvailable: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProductVariantSelect;

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

async function requireAdminResponse(
  requireAdmin: AdminVariantHandlerDependencies["requireAdmin"],
): Promise<Response | null> {
  try {
    const authorization = await requireAdmin();
    return authorization.ok ? null : authorization.response;
  } catch {
    return errorResponse("Authorization check failed.", 500);
  }
}

function invalidVariantDataResponse(issues: {
  code: string;
  message: string;
  path: PropertyKey[];
}[]): Response {
  return Response.json(
    {
      error: "Invalid variant data.",
      details: issues.map(({ code, message, path }) => ({ code, message, path })),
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

function uniqueVariantConflictResponse(): Response {
  return errorResponse("A variant with this SKU or size already exists.", 409);
}

export function createAdminProductVariantPostHandler(
  dependencies: AdminVariantHandlerDependencies,
): (request: Request, context: ProductRouteContext) => Promise<Response> {
  return async function POST(
    request: Request,
    context: ProductRouteContext,
  ): Promise<Response> {
    const authorizationResponse = await requireAdminResponse(dependencies.requireAdmin);
    if (authorizationResponse) return authorizationResponse;

    let params: { id: string };
    try {
      params = await context.params;
    } catch {
      return errorResponse("Unable to read product ID.", 500);
    }

    const parsedProductId = productIdSchema.safeParse(params.id);
    if (!parsedProductId.success) return errorResponse("Invalid product ID.", 400);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Request body must contain valid JSON.", 400);
    }

    const parsedBody = createProductVariantSchema.safeParse(body);
    if (!parsedBody.success) {
      return invalidVariantDataResponse(parsedBody.error.issues);
    }

    try {
      const result = await dependencies.prisma.$transaction(async (transaction) => {
        const product = await transaction.product.findUnique({
          where: { id: parsedProductId.data },
          select: { id: true },
        });

        if (!product) return { type: "not-found" as const };

        const input = parsedBody.data;
        const variant = await transaction.productVariant.create({
          data: {
            sku: input.sku,
            sizeType: input.sizeType,
            sizeLabel: input.sizeLabel,
            priceOverride: input.priceOverride ?? null,
            stockOnHand: input.stockOnHand,
            stockReserved: input.stockReserved,
            isAvailable: input.isAvailable,
            product: { connect: { id: parsedProductId.data } },
          },
          select: productVariantResponseSelect,
        });

        return { type: "created" as const, variant };
      });

      if (result.type === "not-found") {
        return errorResponse("Product not found.", 404);
      }

      return Response.json({ variant: result.variant }, { status: 201 });
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2002")) {
        return uniqueVariantConflictResponse();
      }

      if (hasPrismaErrorCode(error, "P2025")) {
        return errorResponse("Product not found.", 404);
      }

      return errorResponse("Unable to create product variant.", 500);
    }
  };
}

export function createAdminProductVariantPatchHandler(
  dependencies: AdminVariantHandlerDependencies,
): (request: Request, context: ProductVariantRouteContext) => Promise<Response> {
  return async function PATCH(
    request: Request,
    context: ProductVariantRouteContext,
  ): Promise<Response> {
    const authorizationResponse = await requireAdminResponse(dependencies.requireAdmin);
    if (authorizationResponse) return authorizationResponse;

    let params: { id: string; variantId: string };
    try {
      params = await context.params;
    } catch {
      return errorResponse("Unable to read product and variant IDs.", 500);
    }

    const parsedProductId = productIdSchema.safeParse(params.id);
    const parsedVariantId = productIdSchema.safeParse(params.variantId);
    if (!parsedProductId.success) return errorResponse("Invalid product ID.", 400);
    if (!parsedVariantId.success) return errorResponse("Invalid variant ID.", 400);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Request body must contain valid JSON.", 400);
    }

    const parsedBody = updateProductVariantSchema.safeParse(body);
    if (!parsedBody.success) {
      return invalidVariantDataResponse(parsedBody.error.issues);
    }

    try {
      const result = await dependencies.prisma.$transaction(async (transaction) => {
        const currentVariant = await transaction.productVariant.findFirst({
          where: {
            id: parsedVariantId.data,
            productId: parsedProductId.data,
          },
          select: { id: true, stockOnHand: true, stockReserved: true },
        });

        if (!currentVariant) return { type: "not-found" as const };

        const input = parsedBody.data;
        const effectiveStockOnHand = input.stockOnHand ?? currentVariant.stockOnHand;
        const effectiveStockReserved = input.stockReserved ?? currentVariant.stockReserved;
        if (effectiveStockReserved > effectiveStockOnHand) {
          return {
            type: "invalid-inventory" as const,
          };
        }

        const data: Prisma.ProductVariantUpdateInput = {};
        if (input.sizeType !== undefined) data.sizeType = input.sizeType;
        if (input.sizeLabel !== undefined) data.sizeLabel = input.sizeLabel;
        if (input.sku !== undefined) data.sku = input.sku;
        if (input.priceOverride !== undefined) data.priceOverride = input.priceOverride;
        if (input.stockOnHand !== undefined) data.stockOnHand = input.stockOnHand;
        if (input.stockReserved !== undefined) data.stockReserved = input.stockReserved;
        if (input.isAvailable !== undefined) data.isAvailable = input.isAvailable;

        const variant = await transaction.productVariant.update({
          where: {
            id: parsedVariantId.data,
            productId: parsedProductId.data,
          },
          data,
          select: productVariantResponseSelect,
        });

        return { type: "updated" as const, variant };
      });

      if (result.type === "not-found") {
        return errorResponse("Variant not found for this product.", 404);
      }

      if (result.type === "invalid-inventory") {
        return errorResponse("Reserved stock cannot exceed stock on hand.", 400);
      }

      return Response.json({ variant: result.variant });
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2002")) {
        return uniqueVariantConflictResponse();
      }

      if (hasPrismaErrorCode(error, "P2025")) {
        return errorResponse("Variant not found for this product.", 404);
      }

      return errorResponse("Unable to update product variant.", 500);
    }
  };
}

export function createAdminProductVariantDeleteHandler(
  dependencies: AdminVariantHandlerDependencies,
): (request: Request, context: ProductVariantRouteContext) => Promise<Response> {
  return async function DELETE(
    _request: Request,
    context: ProductVariantRouteContext,
  ): Promise<Response> {
    const authorizationResponse = await requireAdminResponse(dependencies.requireAdmin);
    if (authorizationResponse) return authorizationResponse;

    let params: { id: string; variantId: string };
    try {
      params = await context.params;
    } catch {
      return errorResponse("Unable to read product and variant IDs.", 500);
    }

    const parsedProductId = productIdSchema.safeParse(params.id);
    const parsedVariantId = productIdSchema.safeParse(params.variantId);
    if (!parsedProductId.success) return errorResponse("Invalid product ID.", 400);
    if (!parsedVariantId.success) return errorResponse("Invalid variant ID.", 400);

    try {
      const result = await dependencies.prisma.$transaction(
        async (transaction) => {
          const variant = await transaction.productVariant.findFirst({
            where: {
              id: parsedVariantId.data,
              productId: parsedProductId.data,
            },
            select: { id: true },
          });

          if (!variant) return { type: "not-found" as const };

          const orderItemCount = await transaction.orderItem.count({
            where: { variantId: parsedVariantId.data },
          });

          if (orderItemCount > 0) return { type: "in-use" as const };

          await transaction.productVariant.delete({
            where: {
              id: parsedVariantId.data,
              productId: parsedProductId.data,
            },
            select: { id: true },
          });

          return { type: "deleted" as const, id: variant.id };
        },
        { isolationLevel: "Serializable" },
      );

      if (result.type === "not-found") {
        return errorResponse("Variant not found for this product.", 404);
      }

      if (result.type === "in-use") {
        return errorResponse("Variant is referenced by existing order items.", 409);
      }

      return Response.json({ variant: { id: result.id } });
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2034")) {
        return errorResponse("Variant usage changed during deletion. Please retry.", 409);
      }

      if (hasPrismaErrorCode(error, "P2025")) {
        return errorResponse("Variant not found for this product.", 404);
      }

      return errorResponse("Unable to delete product variant.", 500);
    }
  };
}
