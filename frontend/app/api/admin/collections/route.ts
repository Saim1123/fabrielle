import { createAdminCollectionListGetHandler, createAdminCollectionPostHandler } from "@/lib/admin-collection-handlers.mts";
import { requireAdmin } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const GET = createAdminCollectionListGetHandler({ requireAdmin, prisma });
export const POST = createAdminCollectionPostHandler({ requireAdmin, prisma });
