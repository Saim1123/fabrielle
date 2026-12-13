import type { PrismaClient } from "../app/generated/prisma/client";
import { productIdSchema } from "./schemas/product.mts";

type AdminProductArchiveHandlerDependencies = {
  requireAdmin: () => Promise<
    | { ok: true }
    | { ok: false; response: Response }
  >;
  prisma: Pick<PrismaClient, "$transaction">;
};

type ProductArchiveRouteContext = {
  params: Promise<{ id: string }>;
};

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export function createAdminProductArchivePostHandler(
  dependencies: AdminProductArchiveHandlerDependencies,
): (request: Request, context: ProductArchiveRouteContext) => Promise<Response> {
  return async function POST(
    _request: Request,
    context: ProductArchiveRouteContext,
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
            status: { not: "ARCHIVED" },
          },
          data: { status: "ARCHIVED" },
        });

        if (updated.count > 0) {
          return {
            type: "archived" as const,
            id: parsedId.data,
            status: "ARCHIVED" as const,
          };
        }

        const existingProduct = await transaction.product.findUnique({
          where: { id: parsedId.data },
          select: { id: true, status: true },
        });

        if (!existingProduct) return { type: "not-found" as const };

        if (existingProduct.status === "ARCHIVED") {
          return {
            type: "archived" as const,
            id: existingProduct.id,
            status: "ARCHIVED" as const,
          };
        }

        const archivedProduct = await transaction.product.update({
          where: { id: parsedId.data },
          data: { status: "ARCHIVED" },
          select: { id: true, status: true },
        });

        return {
          type: "archived" as const,
          id: archivedProduct.id,
          status: archivedProduct.status,
        };
      });

      if (result.type === "not-found") {
        return errorResponse("Product not found.", 404);
      }

      return Response.json({ product: { id: result.id, status: result.status } });
    } catch {
      return errorResponse("Unable to archive product.", 500);
    }
  };
}
