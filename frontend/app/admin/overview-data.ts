import { prisma } from "@/lib/prisma";

export async function getOverviewData() {
  try {
    const [products, active, drafts, categories, collections, missingImages, outOfStock, recent] =
      await Promise.all([
        prisma.product.count(),
        prisma.product.count({ where: { status: "ACTIVE" } }),
        prisma.product.count({ where: { status: "DRAFT" } }),
        prisma.category.count(),
        prisma.collection.count(),
        prisma.product.count({ where: { status: "ACTIVE", images: { none: {} } } }),
        prisma.product.count({ where: {
          status: "ACTIVE",
          variants: { none: { isAvailable: true, stockOnHand: { gt: prisma.productVariant.fields.stockReserved } } },
        } }),
        prisma.product.findMany({
          take: 5,
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            name: true,
            status: true,
            updatedAt: true,
            category: { select: { name: true } },
            images: { where: { isPrimary: true }, take: 1, select: { url: true, altText: true } },
          },
        }),
      ]);

    return {
      products,
      active,
      drafts,
      categories,
      collections,
      missingImages,
      outOfStock,
      recent: recent.map((product) => ({
        ...product,
        updatedAt: product.updatedAt.toISOString(),
      })),
    };
  } catch (error) {
    console.error("Unable to load admin overview", error);
    return null;
  }
}

export type OverviewData = NonNullable<Awaited<ReturnType<typeof getOverviewData>>>;
