import { requireAdmin } from "@/lib/authorization";
import { createAdminProductArchivePostHandler } from "@/lib/admin-product-archive-handler.mts";
import { prisma } from "@/lib/prisma";

export const POST = createAdminProductArchivePostHandler({
  requireAdmin,
  prisma,
});
