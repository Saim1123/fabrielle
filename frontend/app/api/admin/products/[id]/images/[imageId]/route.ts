import { requireAdmin } from "@/lib/authorization";
import {
  createAdminProductImageDeleteHandler,
  createAdminProductImagePatchHandler,
} from "@/lib/admin-product-image-handlers.mts";
import { prisma } from "@/lib/prisma";

export const PATCH = createAdminProductImagePatchHandler({
  requireAdmin,
  prisma,
});

export const DELETE = createAdminProductImageDeleteHandler({
  requireAdmin,
  prisma,
});
