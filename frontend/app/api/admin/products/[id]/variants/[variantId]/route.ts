import { requireAdmin } from "@/lib/authorization";
import {
  createAdminProductVariantDeleteHandler,
  createAdminProductVariantPatchHandler,
} from "@/lib/admin-product-variant-handlers.mts";
import { prisma } from "@/lib/prisma";

export const PATCH = createAdminProductVariantPatchHandler({
  requireAdmin,
  prisma,
});

export const DELETE = createAdminProductVariantDeleteHandler({
  requireAdmin,
  prisma,
});
