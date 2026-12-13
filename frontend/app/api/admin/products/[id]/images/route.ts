import { requireAdmin } from "@/lib/authorization";
import { createAdminProductImagePostHandler } from "@/lib/admin-product-image-handlers.mts";
import { prisma } from "@/lib/prisma";

export const POST = createAdminProductImagePostHandler({
  requireAdmin,
  prisma,
});
