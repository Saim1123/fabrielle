import type { Prisma, PrismaClient } from "../app/generated/prisma/client";
import { z } from "zod";

type BagValidationPrisma = Pick<PrismaClient, "product">;

const requestSchema = z.strictObject({
  productId: z.string().trim().min(1).max(191),
  variantId: z.string().trim().min(1).max(191),
});

const productValidationSelect = {
  id: true,
  name: true,
  price: true,
  images: {
    orderBy: [
      { isPrimary: "desc" },
      { sortOrder: "asc" },
      { createdAt: "asc" },
      { id: "asc" },
    ],
    take: 1,
    select: { url: true },
  },
  variants: {
    take: 1,
    select: {
      id: true,
      sizeType: true,
      sizeLabel: true,
      priceOverride: true,
      stockOnHand: true,
      stockReserved: true,
      isAvailable: true,
    },
  },
} satisfies Prisma.ProductSelect;

type ValidatedProduct = Prisma.ProductGetPayload<{ select: typeof productValidationSelect }>;

function unavailableProduct(): Response {
  return Response.json({ error: "This product is no longer available." }, { status: 404 });
}

function unavailableVariant(): Response {
  return Response.json({ error: "This size is currently unavailable. Please choose another option." }, { status: 409 });
}

function mapValidatedBagItem(product: ValidatedProduct) {
  const variant = product.variants[0];
  if (!variant || !variant.isAvailable || variant.stockOnHand - variant.stockReserved <= 0) {
    return null;
  }

  return {
    productId: product.id,
    variantId: variant.id,
    productName: product.name,
    sizeType: variant.sizeType,
    sizeLabel: variant.sizeLabel,
    productImage: product.images[0]?.url ?? null,
    unitPrice: (variant.priceOverride ?? product.price).toString(),
  };
}

export function createShoppingBagValidationPostHandler(
  prisma: BagValidationPrisma,
): (request: Request) => Promise<Response> {
  return async function POST(request: Request): Promise<Response> {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid request body." }, { status: 400 });
    }

    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "A valid product and size are required." }, { status: 400 });
    }

    try {
      const product = await prisma.product.findFirst({
        where: { id: parsed.data.productId, status: "ACTIVE" },
        select: {
          ...productValidationSelect,
          variants: { ...productValidationSelect.variants, where: { id: parsed.data.variantId } },
        },
      });
      if (!product) return unavailableProduct();

      const item = mapValidatedBagItem(product as ValidatedProduct);
      if (!item) return unavailableVariant();
      return Response.json({ item, productActive: true, variantAvailable: true });
    } catch {
      return Response.json({ error: "The bag could not be updated. Please try again." }, { status: 500 });
    }
  };
}
