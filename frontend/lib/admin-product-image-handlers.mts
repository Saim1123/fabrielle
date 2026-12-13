import type { Prisma, PrismaClient } from "../app/generated/prisma/client";
import {
  productIdSchema,
  productImageSchema,
  updateProductImageSchema,
} from "./schemas/product.mts";

type AdminImageHandlerDependencies = {
  requireAdmin: () => Promise<
    | { ok: true }
    | { ok: false; response: Response }
  >;
  prisma: Pick<PrismaClient, "$transaction">;
};

type ProductRouteContext = {
  params: Promise<{ id: string }>;
};

type ProductImageRouteContext = {
  params: Promise<{ id: string; imageId: string }>;
};

export const productImageResponseSelect = {
  id: true,
  url: true,
  altText: true,
  sortOrder: true,
  isPrimary: true,
  createdAt: true,
} satisfies Prisma.ProductImageSelect;

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

async function requireAdminResponse(
  requireAdmin: AdminImageHandlerDependencies["requireAdmin"],
): Promise<Response | null> {
  try {
    const authorization = await requireAdmin();
    return authorization.ok ? null : authorization.response;
  } catch {
    return errorResponse("Authorization check failed.", 500);
  }
}

function invalidImageDataResponse(issues: {
  code: string;
  message: string;
  path: PropertyKey[];
}[]): Response {
  return Response.json(
    {
      error: "Invalid image data.",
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

function transactionConflictResponse(): Response {
  return errorResponse("Image state changed concurrently. Please retry.", 409);
}

export function createAdminProductImagePostHandler(
  dependencies: AdminImageHandlerDependencies,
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

    const parsedBody = productImageSchema.safeParse(body);
    if (!parsedBody.success) return invalidImageDataResponse(parsedBody.error.issues);

    try {
      const result = await dependencies.prisma.$transaction(
        async (transaction) => {
          const product = await transaction.product.findUnique({
            where: { id: parsedProductId.data },
            select: { id: true },
          });

          if (!product) return { type: "not-found" as const };

          const input = parsedBody.data;
          if (input.isPrimary) {
            await transaction.productImage.updateMany({
              where: { productId: parsedProductId.data, isPrimary: true },
              data: { isPrimary: false },
            });
          }

          const image = await transaction.productImage.create({
            data: {
              url: input.url,
              altText: input.altText ?? null,
              sortOrder: input.sortOrder,
              isPrimary: input.isPrimary,
              product: { connect: { id: parsedProductId.data } },
            },
            select: productImageResponseSelect,
          });

          return { type: "created" as const, image };
        },
        { isolationLevel: "Serializable" },
      );

      if (result.type === "not-found") {
        return errorResponse("Product not found.", 404);
      }

      return Response.json({ image: result.image }, { status: 201 });
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2034")) {
        return transactionConflictResponse();
      }

      if (hasPrismaErrorCode(error, "P2025")) {
        return errorResponse("Product not found.", 404);
      }

      return errorResponse("Unable to create product image.", 500);
    }
  };
}

export function createAdminProductImagePatchHandler(
  dependencies: AdminImageHandlerDependencies,
): (request: Request, context: ProductImageRouteContext) => Promise<Response> {
  return async function PATCH(
    request: Request,
    context: ProductImageRouteContext,
  ): Promise<Response> {
    const authorizationResponse = await requireAdminResponse(dependencies.requireAdmin);
    if (authorizationResponse) return authorizationResponse;

    let params: { id: string; imageId: string };
    try {
      params = await context.params;
    } catch {
      return errorResponse("Unable to read product and image IDs.", 500);
    }

    const parsedProductId = productIdSchema.safeParse(params.id);
    const parsedImageId = productIdSchema.safeParse(params.imageId);
    if (!parsedProductId.success) return errorResponse("Invalid product ID.", 400);
    if (!parsedImageId.success) return errorResponse("Invalid image ID.", 400);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Request body must contain valid JSON.", 400);
    }

    const parsedBody = updateProductImageSchema.safeParse(body);
    if (!parsedBody.success) return invalidImageDataResponse(parsedBody.error.issues);

    try {
      const result = await dependencies.prisma.$transaction(
        async (transaction) => {
          const image = await transaction.productImage.findFirst({
            where: {
              id: parsedImageId.data,
              productId: parsedProductId.data,
            },
            select: { id: true },
          });

          if (!image) return { type: "not-found" as const };

          const input = parsedBody.data;
          if (input.isPrimary === true) {
            await transaction.productImage.updateMany({
              where: {
                productId: parsedProductId.data,
                isPrimary: true,
                id: { not: parsedImageId.data },
              },
              data: { isPrimary: false },
            });
          }

          const data: Prisma.ProductImageUpdateInput = {};
          if (input.url !== undefined) data.url = input.url;
          if (input.altText !== undefined) data.altText = input.altText;
          if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
          if (input.isPrimary !== undefined) data.isPrimary = input.isPrimary;

          const updatedImage = await transaction.productImage.update({
            where: {
              id: parsedImageId.data,
              productId: parsedProductId.data,
            },
            data,
            select: productImageResponseSelect,
          });

          return { type: "updated" as const, image: updatedImage };
        },
        { isolationLevel: "Serializable" },
      );

      if (result.type === "not-found") {
        return errorResponse("Image not found for this product.", 404);
      }

      return Response.json({ image: result.image });
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2034")) {
        return transactionConflictResponse();
      }

      if (hasPrismaErrorCode(error, "P2025")) {
        return errorResponse("Image not found for this product.", 404);
      }

      return errorResponse("Unable to update product image.", 500);
    }
  };
}

export function createAdminProductImageDeleteHandler(
  dependencies: AdminImageHandlerDependencies,
): (request: Request, context: ProductImageRouteContext) => Promise<Response> {
  return async function DELETE(
    _request: Request,
    context: ProductImageRouteContext,
  ): Promise<Response> {
    const authorizationResponse = await requireAdminResponse(dependencies.requireAdmin);
    if (authorizationResponse) return authorizationResponse;

    let params: { id: string; imageId: string };
    try {
      params = await context.params;
    } catch {
      return errorResponse("Unable to read product and image IDs.", 500);
    }

    const parsedProductId = productIdSchema.safeParse(params.id);
    const parsedImageId = productIdSchema.safeParse(params.imageId);
    if (!parsedProductId.success) return errorResponse("Invalid product ID.", 400);
    if (!parsedImageId.success) return errorResponse("Invalid image ID.", 400);

    try {
      const result = await dependencies.prisma.$transaction(
        async (transaction) => {
          const image = await transaction.productImage.findFirst({
            where: {
              id: parsedImageId.data,
              productId: parsedProductId.data,
            },
            select: { id: true, isPrimary: true },
          });

          if (!image) return { type: "not-found" as const };

          if (image.isPrimary) {
            const replacement = await transaction.productImage.findFirst({
              where: {
                productId: parsedProductId.data,
                id: { not: parsedImageId.data },
              },
              orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
              select: { id: true },
            });

            if (replacement) {
              await transaction.productImage.updateMany({
                where: { productId: parsedProductId.data, isPrimary: true },
                data: { isPrimary: false },
              });
              await transaction.productImage.update({
                where: {
                  id: replacement.id,
                  productId: parsedProductId.data,
                },
                data: { isPrimary: true },
                select: { id: true },
              });
            }
          }

          await transaction.productImage.delete({
            where: {
              id: parsedImageId.data,
              productId: parsedProductId.data,
            },
            select: { id: true },
          });

          return { type: "deleted" as const, id: image.id };
        },
        { isolationLevel: "Serializable" },
      );

      if (result.type === "not-found") {
        return errorResponse("Image not found for this product.", 404);
      }

      return Response.json({ image: { id: result.id } });
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2034")) {
        return transactionConflictResponse();
      }

      if (hasPrismaErrorCode(error, "P2025")) {
        return errorResponse("Image not found for this product.", 404);
      }

      return errorResponse("Unable to delete product image.", 500);
    }
  };
}
