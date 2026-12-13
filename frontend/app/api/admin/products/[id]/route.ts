import { requireAdmin } from "@/lib/authorization";
import { createAdminProductDetailGetHandler } from "@/lib/admin-product-detail-handler.mts";
import { createAdminProductPatchHandler } from "@/lib/admin-product-patch-handler.mts";
import { prisma } from "@/lib/prisma";

export const GET = createAdminProductDetailGetHandler({
  requireAdmin,
  prisma,
});

export const PATCH = createAdminProductPatchHandler({
  requireAdmin,
  prisma,
});
