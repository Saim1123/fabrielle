import { requireAdmin } from "@/lib/authorization";
import { createAdminProductPostHandler } from "@/lib/admin-product-handler.mts";
import { createAdminProductListGetHandler } from "@/lib/admin-product-list-handler.mts";
import { prisma } from "@/lib/prisma";

export const GET = createAdminProductListGetHandler({
  requireAdmin,
  prisma,
});

export const POST = createAdminProductPostHandler({
  requireAdmin,
  prisma,
});
