import type { Prisma, PrismaClient } from "../app/generated/prisma/client";
import { productIdSchema } from "./schemas/product.mts";

type AdminProductDetailHandlerDependencies = {
  requireAdmin: () => Promise<
    | { ok: true }
    | { ok: false; response: Response }
  >;
  prisma: Pick<PrismaClient, "product">;
};

type ProductDetailRouteContext = {
  params: Promise<{ id: string }>;
};

export const productDetailSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  shortDescription: true,
  price: true,
  compareAtPrice: true,
  status: true,
  isFeatured: true,
  seoTitle: true,
  seoDescription: true,
  categoryId: true,
  createdAt: true,
  updatedAt: true,
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      imageUrl: true,
      isActive: true,
    },
  },
  collections: {
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      imageUrl: true,
      isActive: true,
    },
  },
  variants: {
    orderBy: [
      { sizeType: "asc" },
      { sizeLabel: "asc" },
      { id: "asc" },
    ],
    select: {
      id: true,
      sku: true,
      sizeType: true,
      sizeLabel: true,
      priceOverride: true,
      stockOnHand: true,
      stockReserved: true,
      isAvailable: true,
    },
  },
  images: {
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: {
      id: true,
      url: true,
      altText: true,
      sortOrder: true,
      isPrimary: true,
    },
  },
} satisfies Prisma.ProductSelect;

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export function createAdminProductDetailGetHandler(
  dependencies: AdminProductDetailHandlerDependencies,
): (request: Request, context: ProductDetailRouteContext) => Promise<Response> {
  return async function GET(
    _request: Request,
    context: ProductDetailRouteContext,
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
      const product = await dependencies.prisma.product.findUnique({
        where: { id: parsedId.data },
        select: productDetailSelect,
      });

      if (!product) return errorResponse("Product not found.", 404);

      return Response.json({ product });
    } catch {
      return errorResponse("Unable to retrieve product.", 500);
    }
  };
}
