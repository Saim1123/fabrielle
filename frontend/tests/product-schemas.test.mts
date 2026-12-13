import assert from "node:assert/strict";
import test from "node:test";

import {
  createProductSchema,
  createProductVariantSchema,
  productImageSchema,
  updateProductSchema,
  updateProductVariantSchema,
} from "../lib/schemas/product.mts";

const validProduct = {
  name: "Embroidered Lawn Suit",
  slug: "embroidered-lawn-suit",
  price: 125.5,
};

test("accepts a valid product and applies create defaults", () => {
  const result = createProductSchema.safeParse(validProduct);

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.status, "DRAFT");
    assert.equal(result.data.isFeatured, false);
    assert.deepEqual(result.data.collectionIds, []);
    assert.deepEqual(result.data.variants, []);
    assert.deepEqual(result.data.images, []);
  }
});

test("rejects missing required product fields", () => {
  const result = createProductSchema.safeParse({});

  assert.equal(result.success, false);
  if (!result.success) {
    const paths = result.error.issues.map((issue) => issue.path[0]);
    assert.ok(paths.includes("name"));
    assert.ok(paths.includes("slug"));
    assert.ok(paths.includes("price"));
  }
});

test("rejects negative prices", () => {
  assert.equal(
    createProductSchema.safeParse({ ...validProduct, price: -0.01 }).success,
    false,
  );
  assert.equal(
    createProductVariantSchema.safeParse({
      sizeType: "STANDARD",
      sizeLabel: "M",
      sku: "FAB-M",
      priceOverride: -1,
    }).success,
    false,
  );
});

test("compare-at price must exceed selling price", () => {
  assert.equal(
    createProductSchema.safeParse({
      ...validProduct,
      compareAtPrice: validProduct.price,
    }).success,
    false,
  );
  assert.equal(
    updateProductSchema.safeParse({ price: 100, compareAtPrice: 100 }).success,
    false,
  );
  assert.equal(updateProductSchema.safeParse({ price: 100 }).success, true);
  assert.equal(updateProductSchema.safeParse({ compareAtPrice: 150 }).success, true);
  assert.equal(updateProductSchema.safeParse({ compareAtPrice: null }).success, true);
  assert.equal(
    updateProductSchema.safeParse({ price: 100, compareAtPrice: 120 }).success,
    true,
  );
});

test("rejects slugs outside the lowercase hyphenated format", () => {
  for (const slug of ["Embroidered-Suit", "-embroidered", "embroidered--suit", "embroidered suit"]) {
    assert.equal(
      createProductSchema.safeParse({ ...validProduct, slug }).success,
      false,
      `expected ${slug} to be rejected`,
    );
  }
});

test("rejects duplicate collection IDs after trimming", () => {
  const result = createProductSchema.safeParse({
    ...validProduct,
    collectionIds: ["collection-1", " collection-1 "],
  });

  assert.equal(result.success, false);
});

test("rejects negative inventory and reserved stock above on-hand stock", () => {
  const baseVariant = {
    sizeType: "STANDARD",
    sizeLabel: "M",
    sku: "FAB-M",
  };

  assert.equal(
    createProductVariantSchema.safeParse({ ...baseVariant, stockOnHand: -1 }).success,
    false,
  );
  assert.equal(
    createProductVariantSchema.safeParse({
      ...baseVariant,
      stockOnHand: 2,
      stockReserved: 3,
    }).success,
    false,
  );
  assert.equal(
    updateProductVariantSchema.safeParse({
      stockOnHand: 2,
      stockReserved: 3,
    }).success,
    false,
  );
  assert.equal(updateProductVariantSchema.safeParse({ stockOnHand: 3 }).success, true);
  assert.equal(updateProductVariantSchema.safeParse({ stockReserved: 1 }).success, true);
  assert.equal(
    updateProductVariantSchema.safeParse({ stockOnHand: 3, stockReserved: 2 }).success,
    true,
  );
});

test("accepts STANDARD and CUSTOM variants with valid inventory", () => {
  for (const sizeType of ["STANDARD", "CUSTOM"]) {
    const result = createProductVariantSchema.safeParse({
      sizeType,
      sizeLabel: sizeType === "CUSTOM" ? "Custom measurements" : "M",
      sku: `FAB-${sizeType}`,
      stockOnHand: 5,
      stockReserved: 2,
    });

    assert.equal(result.success, true);
  }
});

test("validates image URLs and nonnegative display order", () => {
  assert.equal(
    productImageSchema.safeParse({ url: "https://cdn.fabrielle.com/suit.webp" }).success,
    true,
  );
  assert.equal(
    productImageSchema.safeParse({ url: "ftp://cdn.fabrielle.com/suit.webp" }).success,
    false,
  );
  assert.equal(
    productImageSchema.safeParse({
      url: "https://cdn.fabrielle.com/suit.webp",
      sortOrder: -1,
    }).success,
    false,
  );
});

test("product creation accepts at most one primary image", () => {
  const images = [
    { url: "https://cdn.fabrielle.com/one.webp", isPrimary: true },
    { url: "https://cdn.fabrielle.com/two.webp", isPrimary: true },
  ];

  assert.equal(
    createProductSchema.safeParse({
      name: "Embroidered Lawn Suit",
      slug: "embroidered-lawn-suit",
      price: 125.5,
      images,
    }).success,
    false,
  );
});

test("product updates are partial but cannot be empty or contain invalid values", () => {
  assert.equal(updateProductSchema.safeParse({ name: "Updated name" }).success, true);
  assert.equal(updateProductSchema.safeParse({}).success, false);
  assert.equal(updateProductSchema.safeParse({ name: "   " }).success, false);
});
