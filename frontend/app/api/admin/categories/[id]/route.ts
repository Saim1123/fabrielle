import { createAdminCategoryDeleteHandler, createAdminCategoryGetHandler, createAdminCategoryPatchHandler } from "@/lib/admin-category-handlers.mts";
import { requireAdmin } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const PATCH = createAdminCategoryPatchHandler({ requireAdmin, prisma });
export const DELETE = createAdminCategoryDeleteHandler({ requireAdmin, prisma });
export const GET = createAdminCategoryGetHandler({ requireAdmin, prisma });
