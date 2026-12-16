import assert from "node:assert/strict";
import test from "node:test";

import { formatUsdCents } from "../lib/currency.mts";
import {
  addShoppingBagItem,
  calculateShoppingBagLineCents,
  calculateShoppingBagSubtotalCents,
  clearShoppingBag,
  MAX_BAG_QUANTITY,
  removeShoppingBagItem,
  restoreShoppingBag,
  serializeShoppingBag,
  setShoppingBagQuantity,
  validateBagQuantity,
  type NewShoppingBagItem,
  type ShoppingBagItem,
} from "../lib/shopping-bag.mts";

const item: NewShoppingBagItem = {
  productId: "product-1",
  variantId: "variant-1",
  productName: "Embroidered Lawn Suit",
  sizeType: "STANDARD",
  sizeLabel: "Small",
  productImage: "https://cdn.example/suit.webp",
  unitPrice: "12500.25",
};

test("adds an available product variant as one display snapshot line", () => {
  const result = addShoppingBagItem([], item, { productActive: true, variantAvailable: true });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.kind, "added");
  assert.deepEqual(result.items, [{ ...item, quantity: 1 }]);
});

test("adding the same variant increases its quantity rather than adding another line", () => {
  const first = addShoppingBagItem([], item, { productActive: true, variantAvailable: true });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  const second = addShoppingBagItem(first.items, { ...item, productName: "Updated name" }, {
    productActive: true,
    variantAvailable: true,
  });
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.kind, "increased");
  assert.equal(second.items.length, 1);
  assert.equal(second.items[0]?.quantity, 2);
  assert.equal(second.items[0]?.productName, "Updated name");
});

test("inactive products and unavailable variants cannot be added", () => {
  const inactive = addShoppingBagItem([], item, { productActive: false, variantAvailable: true });
  const unavailable = addShoppingBagItem([], item, { productActive: true, variantAvailable: false });
  assert.deepEqual(inactive, { ok: false, items: [], reason: "inactive-product" });
  assert.deepEqual(unavailable, { ok: false, items: [], reason: "unavailable-variant" });
});

test("removes an individual variant and clears the full bag", () => {
  const secondItem = { ...item, productId: "product-2", variantId: "variant-2", productName: "Silk Set" };
  const first = addShoppingBagItem([], item, { productActive: true, variantAvailable: true });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  const second = addShoppingBagItem(first.items, secondItem, { productActive: true, variantAvailable: true });
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.deepEqual(removeShoppingBagItem(second.items, "variant-1"), [{ ...secondItem, quantity: 1 }]);
  assert.deepEqual(clearShoppingBag(), []);
});

test("quantity validation rejects zero, negative, fractions, and values over the limit", () => {
  for (const invalid of [0, -1, 1.5, MAX_BAG_QUANTITY + 1, Number.NaN]) {
    assert.equal(validateBagQuantity(invalid), false);
  }
  assert.equal(validateBagQuantity(1), true);
  assert.equal(validateBagQuantity(MAX_BAG_QUANTITY), true);

  const current = [{ ...item, quantity: 2 } as ShoppingBagItem];
  assert.equal(setShoppingBagQuantity(current, "variant-1", 0), current);
  assert.deepEqual(setShoppingBagQuantity(current, "variant-1", 4), [{ ...current[0], quantity: 4 }]);
});

test("subtotal math uses integer cents for line and bag totals", () => {
  const items: ShoppingBagItem[] = [
    { ...item, quantity: 2 },
    { ...item, variantId: "variant-2", unitPrice: "10.10", quantity: 3 },
  ];
  assert.equal(calculateShoppingBagLineCents(items[0]!), 2_500_050);
  assert.equal(calculateShoppingBagSubtotalCents(items), 2_503_080);
  assert.equal(formatUsdCents(calculateShoppingBagSubtotalCents(items)), "$25,030.80");
});

test("bag persistence restores valid lines and safely rejects corrupt or unsupported data", () => {
  const current = [{ ...item, quantity: 3 } as ShoppingBagItem];
  const serialized = serializeShoppingBag(current);
  assert.deepEqual(restoreShoppingBag(serialized), current);
  assert.deepEqual(restoreShoppingBag("not json"), []);
  assert.deepEqual(restoreShoppingBag(JSON.stringify({ version: 2, items: current })), []);
  assert.deepEqual(restoreShoppingBag(JSON.stringify({
    version: 1,
    items: [{ ...current[0], quantity: 0 }],
  })), []);
});

test("restoration merges duplicate variant lines and clamps to the quantity limit", () => {
  const stored = JSON.stringify({
    version: 1,
    items: [
      { ...item, quantity: 70 },
      { ...item, quantity: 70, productName: "Latest display name" },
    ],
  });
  const restored = restoreShoppingBag(stored);
  assert.equal(restored.length, 1);
  assert.equal(restored[0]?.quantity, MAX_BAG_QUANTITY);
  assert.equal(restored[0]?.productName, "Latest display name");
});
