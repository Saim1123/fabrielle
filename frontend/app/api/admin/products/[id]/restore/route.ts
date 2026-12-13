import { requireAdmin } from "@/lib/authorization";
import { createAdminProductRestorePostHandler } from "@/lib/admin-product-restore-handler.mts";
import { prisma } from "@/lib/prisma";

export const POST = createAdminProductRestorePostHandler({
  requireAdmin,
  prisma,
});
