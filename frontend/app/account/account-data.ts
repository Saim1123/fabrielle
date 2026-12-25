import "server-only";

import { requireAuthenticatedUser } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export async function getAccountUser() {
  const authorization = await requireAuthenticatedUser();
  if (!authorization.ok) {
    if (authorization.response.status === 401) return null;
    throw new Error("Account information is currently unavailable.");
  }
  return prisma.user.findUnique({
    where: { id: authorization.user.id },
    select: { id: true, name: true, email: true },
  });
}

export async function getAccountCustomer(email: string) {
  return prisma.customer.findUnique({
    where: { email },
    include: {
      addresses: { orderBy: { createdAt: "desc" } },
      orders: {
        orderBy: { createdAt: "desc" },
        select: { id: true, orderNumber: true, status: true, paymentStatus: true, currency: true, total: true, createdAt: true,
          items: { select: { productName: true, sizeLabel: true, quantity: true, total: true } },
        },
      },
    },
  });
}
