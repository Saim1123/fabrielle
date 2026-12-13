import { requireAdmin } from "@/lib/authorization";
import { createAdminProductPostHandler } from "@/lib/admin-product-handler.mts";
import { prisma } from "@/lib/prisma";

export const POST = createAdminProductPostHandler({
  requireAdmin,
  prisma,
});
