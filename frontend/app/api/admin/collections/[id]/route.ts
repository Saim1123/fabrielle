import { createAdminCollectionDeleteHandler, createAdminCollectionPatchHandler } from "@/lib/admin-collection-handlers.mts";
import { requireAdmin } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const PATCH = createAdminCollectionPatchHandler({ requireAdmin, prisma });
export const DELETE = createAdminCollectionDeleteHandler({ requireAdmin, prisma });
