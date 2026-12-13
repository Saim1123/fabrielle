import type { PrismaClient } from "../app/generated/prisma/client";
import { productIdSchema } from "./schemas/product.mts";

type AdminProductRestoreHandlerDependencies = {
  requireAdmin: () => Promise<
    | { ok: true }
    | { ok: false; response: Response }
  >;
  prisma: Pick<PrismaClient, "$transaction">;
};

type ProductRestoreRouteContext = {
  params: Promise<{ id: string }>;
};

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export function createAdminProductRestorePostHandler(
  dependencies: AdminProductRestoreHandlerDependencies,
): (request: Request, context: ProductRestoreRouteContext) => Promise<Response> {
  return async function POST(
    _request: Request,
    context: ProductRestoreRouteContext,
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

    try {
      const result = await dependencies.prisma.$transaction(async (transaction) => {
        const updated = await transaction.product.updateMany({
          where: {
            id: parsedId.data,
            status: "ARCHIVED",
          },
          data: { status: "DRAFT" },
        });

        if (updated.count > 0) {
          return {
            type: "restored" as const,
            id: parsedId.data,
            status: "DRAFT" as const,
          };
        }

        const existingProduct = await transaction.product.findUnique({
          where: { id: parsedId.data },
          select: { id: true, status: true },
        });

        if (!existingProduct) return { type: "not-found" as const };

        if (existingProduct.status !== "ARCHIVED") {
          return {
            type: "unchanged" as const,
            id: existingProduct.id,
            status: existingProduct.status,
          };
        }

        const restoredProduct = await transaction.product.update({
          where: { id: parsedId.data },
          data: { status: "DRAFT" },
          select: { id: true, status: true },
        });

        return {
          type: "restored" as const,
          id: restoredProduct.id,
          status: restoredProduct.status,
        };
      });

      if (result.type === "not-found") {
        return errorResponse("Product not found.", 404);
      }

      return Response.json({
        product: { id: result.id, status: result.status },
      });
    } catch {
      return errorResponse("Unable to restore product.", 500);
    }
  };
}
