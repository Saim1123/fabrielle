import { requireAdmin } from "@/lib/authorization";
import { createAdminProductVariantPostHandler } from "@/lib/admin-product-variant-handlers.mts";
import { prisma } from "@/lib/prisma";

export const POST = createAdminProductVariantPostHandler({
  requireAdmin,
  prisma,
});
