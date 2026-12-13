import { createAdminCategoryListGetHandler, createAdminCategoryPostHandler } from "@/lib/admin-category-handlers.mts";
import { requireAdmin } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const GET = createAdminCategoryListGetHandler({ requireAdmin, prisma });
export const POST = createAdminCategoryPostHandler({ requireAdmin, prisma });
