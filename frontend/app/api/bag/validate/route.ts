import { createShoppingBagValidationPostHandler } from "@/lib/shopping-bag-validation-handler.mts";
import { prisma } from "@/lib/prisma";

export const POST = createShoppingBagValidationPostHandler(prisma);
