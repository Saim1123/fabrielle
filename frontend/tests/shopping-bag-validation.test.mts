import assert from "node:assert/strict";
import test from "node:test";

import { createShoppingBagValidationPostHandler } from "../lib/shopping-bag-validation-handler.mts";

function decimal(value: string) {
  return { toString: () => value };
}

function makePrisma(options: {
  status?: string;
  variantId?: string;
  isAvailable?: boolean;
  stockOnHand?: number;
  stockReserved?: number;
  fail?: boolean;
} = {}) {
  const calls: Array<Record<string, unknown>> = [];
  const product = {
    id: "product-1",
    name: "Embroidered Lawn Suit",
    status: options.status ?? "ACTIVE",
    price: decimal("12500.00"),
    images: [{ url: "https://cdn.example/suit.webp" }],
    variants: [{
      id: options.variantId ?? "variant-1",
      sizeType: "STANDARD",
      sizeLabel: "Small",
      priceOverride: decimal("13000.00"),
      stockOnHand: options.stockOnHand ?? 5,
      stockReserved: options.stockReserved ?? 2,
      isAvailable: options.isAvailable ?? true,
    }],
  };

  const prisma = {
    product: {
      findFirst: async (args: Record<string, unknown>) => {
        calls.push(args);
        if (options.fail) throw new Error("private database details");
        const where = args.where as { id: string; status: string };
        if (where.id !== product.id || where.status !== "ACTIVE" || product.status !== "ACTIVE") return null;
        const select = args.select as { variants: { where: { id: string } } };
        return {
          ...product,
          variants: product.variants.filter((variant) => variant.id === select.variants.where.id),
        };
      },
    },
  };

  return { prisma: prisma as never, calls };
}

function makeRequest(body: unknown): Request {
  return new Request("http://localhost/api/bag/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("validation returns a fresh display snapshot for an active available variant", async () => {
  const { prisma, calls } = makePrisma();
  const handler = createShoppingBagValidationPostHandler(prisma);
  const response = await handler(makeRequest({ productId: "product-1", variantId: "variant-1" }));
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(calls[0]?.where, { id: "product-1", status: "ACTIVE" });
  assert.deepEqual((calls[0]?.select as { variants: { where: unknown } }).variants.where, { id: "variant-1" });
  assert.deepEqual(data, {
    item: {
      productId: "product-1",
      variantId: "variant-1",
      productName: "Embroidered Lawn Suit",
      sizeType: "STANDARD",
      sizeLabel: "Small",
      productImage: "https://cdn.example/suit.webp",
      unitPrice: "13000.00",
    },
    productActive: true,
    variantAvailable: true,
  });
});

test("inactive products cannot be added", async () => {
  const { prisma } = makePrisma({ status: "ARCHIVED" });
  const handler = createShoppingBagValidationPostHandler(prisma);
  const response = await handler(makeRequest({ productId: "product-1", variantId: "variant-1" }));
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "This product is no longer available." });
});

test("unavailable or mismatched variants return conflict without exposing inventory", async () => {
  for (const options of [
    { isAvailable: false },
    { stockOnHand: 3, stockReserved: 3 },
    { variantId: "a-different-variant" },
  ]) {
    const { prisma } = makePrisma(options);
    const handler = createShoppingBagValidationPostHandler(prisma);
    const response = await handler(makeRequest({ productId: "product-1", variantId: "variant-1" }));
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), {
      error: "This size is currently unavailable. Please choose another option.",
    });
  }
});

test("malformed requests and database failures return safe errors", async () => {
  const { prisma } = makePrisma();
  const handler = createShoppingBagValidationPostHandler(prisma);
  const invalid = await handler(makeRequest({ productId: "", variantId: "variant-1", price: "0.01" }));
  assert.equal(invalid.status, 400);

  const failingHandler = createShoppingBagValidationPostHandler(makePrisma({ fail: true }).prisma);
  const failing = await failingHandler(makeRequest({ productId: "product-1", variantId: "variant-1" }));
  assert.equal(failing.status, 500);
  assert.deepEqual(await failing.json(), { error: "The bag could not be updated. Please try again." });
});
