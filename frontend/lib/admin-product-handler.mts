import type { Prisma, PrismaClient } from "../app/generated/prisma/client";
import { createProductSchema } from "./schemas/product.mts";

export const productResponseSelect = {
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
  category: { select: { id: true, name: true, slug: true } },
  collections: { select: { id: true, name: true, slug: true } },
  variants: {
    select: {
      id: true,
      sizeType: true,
      sizeLabel: true,
      sku: true,
      priceOverride: true,
      stockOnHand: true,
      stockReserved: true,
      isAvailable: true,
    },
  },
  images: {
    select: {
      id: true,
      url: true,
      altText: true,
      sortOrder: true,
      isPrimary: true,
    },
  },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProductSelect;

type AdminProductHandlerDependencies = {
  requireAdmin: () => Promise<
    | { ok: true }
    | { ok: false; response: Response }
  >;
  prisma: Pick<PrismaClient, "$transaction">;
};

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export function uniqueConflictMessage(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "meta" in error &&
    typeof error.meta === "object" &&
    error.meta !== null &&
    "target" in error.meta
  ) {
    const target = error.meta.target;
    const fields = Array.isArray(target)
      ? target.map(String)
      : typeof target === "string"
        ? [target]
        : [];

    if (fields.some((field) => field.toLowerCase().includes("slug"))) {
      return "A product with this slug already exists.";
    }

    if (fields.some((field) => field.toLowerCase().includes("sku"))) {
      return "A variant with this SKU already exists.";
    }
  }

  return "A product or variant conflicts with an existing unique value.";
}

export function createAdminProductPostHandler(
  dependencies: AdminProductHandlerDependencies,
): (request: Request) => Promise<Response> {
  return async function POST(request: Request): Promise<Response> {
    try {
      const authorization = await dependencies.requireAdmin();
      if (!authorization.ok) return authorization.response;
    } catch {
      return errorResponse("Authorization check failed.", 500);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Request body must contain valid JSON.", 400);
    }

    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        {
          error: "Invalid product data.",
          details: parsed.error.issues.map(({ code, message, path }) => ({
            code,
            message,
            path,
          })),
        },
        { status: 400 },
      );
    }

    const input = parsed.data;

    try {
      const result = await dependencies.prisma.$transaction(async (transaction) => {
        if (input.categoryId) {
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
        }

        if (input.collectionIds.length > 0) {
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
        }

        const existingSlug = await transaction.product.findUnique({
          where: { slug: input.slug },
          select: { id: true },
        });

        if (existingSlug) {
          return { type: "conflict" as const };
        }

        const data: Prisma.ProductCreateInput = {
          name: input.name,
          slug: input.slug,
          description: input.description ?? null,
          shortDescription: input.shortDescription ?? null,
          price: input.price,
          compareAtPrice: input.compareAtPrice ?? null,
          status: input.status,
          isFeatured: input.isFeatured,
          seoTitle: input.seoTitle ?? null,
          seoDescription: input.seoDescription ?? null,
          ...(input.categoryId
            ? { category: { connect: { id: input.categoryId } } }
            : {}),
          ...(input.collectionIds.length > 0
            ? {
                collections: {
                  connect: input.collectionIds.map((id) => ({ id })),
                },
              }
            : {}),
          variants: {
            create: input.variants.map((variant) => ({
              sizeType: variant.sizeType,
              sizeLabel: variant.sizeLabel,
              sku: variant.sku,
              priceOverride: variant.priceOverride ?? null,
              stockOnHand: variant.stockOnHand,
              stockReserved: variant.stockReserved,
              isAvailable: variant.isAvailable,
            })),
          },
          images: {
            create: input.images.map((image) => ({
              url: image.url,
              altText: image.altText ?? null,
              sortOrder: image.sortOrder,
              isPrimary: image.isPrimary,
            })),
          },
        };

        const product = await transaction.product.create({
          data,
          select: productResponseSelect,
        });

        return { type: "created" as const, product };
      });

      if (result.type === "invalid-reference") {
        return errorResponse(result.message, 400);
      }

      if (result.type === "conflict") {
        return errorResponse("A product with this slug already exists.", 409);
      }

      return Response.json({ product: result.product }, { status: 201 });
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        return errorResponse(uniqueConflictMessage(error), 409);
      }

      console.error("Product creation failed:", error);
      return errorResponse("Unable to create product.", 500);
    }
  };
}
