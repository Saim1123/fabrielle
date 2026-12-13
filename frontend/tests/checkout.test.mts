import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCheckoutSummary,
  CHECKOUT_INFORMATION_STORAGE_VERSION,
  EMPTY_CHECKOUT_INFORMATION,
  restoreCheckoutInformation,
  serializeCheckoutInformation,
  shouldRedirectEmptyCheckout,
  validateCheckoutInformation,
  type CheckoutInformationDraft,
} from "../lib/checkout.mts";
import type { ShoppingBagItem } from "../lib/shopping-bag.mts";

const validInformation: CheckoutInformationDraft = {
  fullName: "Saim Tahir",
  email: "saim@example.com",
  phone: "+44 (0)20 7946 0958",
  country: "United Kingdom",
  stateProvince: "Greater London",
  city: "London",
  streetAddress: "10 Savile Row",
  postalCode: "",
  deliveryInstructions: "",
};

const firstBagItem: ShoppingBagItem = {
  productId: "product-1",
  variantId: "variant-1",
  productName: "Embroidered Lawn Suit",
  sizeType: "STANDARD",
  sizeLabel: "Small",
  productImage: "https://cdn.example/suit.webp",
  unitPrice: "12500.25",
  quantity: 2,
};

test("required contact and delivery fields report field-specific errors", () => {
  const result = validateCheckoutInformation(EMPTY_CHECKOUT_INFORMATION);
  assert.equal(result.success, false);
  if (result.success) return;
  for (const field of ["fullName", "email", "phone", "country", "stateProvince", "city", "streetAddress"] as const) {
    assert.ok(result.errors[field], `${field} should be required`);
  }
  assert.equal(result.errors.postalCode, undefined);
  assert.equal(result.errors.deliveryInstructions, undefined);
});

test("validates email address and accepts an international phone format", () => {
  assert.equal(validateCheckoutInformation(validInformation).success, true);

  const invalidEmail = validateCheckoutInformation({ ...validInformation, email: "not-an-email" });
  assert.equal(invalidEmail.success, false);
  if (!invalidEmail.success) assert.ok(invalidEmail.errors.email);

  const invalidPhone = validateCheckoutInformation({ ...validInformation, phone: "letters only" });
  assert.equal(invalidPhone.success, false);
  if (!invalidPhone.success) assert.ok(invalidPhone.errors.phone);
});

test("postal code and delivery instructions may be left blank", () => {
  const result = validateCheckoutInformation({ ...validInformation, postalCode: "", deliveryInstructions: "" });
  assert.equal(result.success, true);
});

test("checkout information persists and restores between refreshes", () => {
  const stored = serializeCheckoutInformation(validInformation);
  assert.deepEqual(restoreCheckoutInformation(stored), validInformation);
  assert.deepEqual(restoreCheckoutInformation("not json"), EMPTY_CHECKOUT_INFORMATION);
  assert.deepEqual(
    restoreCheckoutInformation(JSON.stringify({ version: CHECKOUT_INFORMATION_STORAGE_VERSION + 1, information: validInformation })),
    EMPTY_CHECKOUT_INFORMATION,
  );
});

test("an empty bag redirects only after bag hydration completes", () => {
  assert.equal(shouldRedirectEmptyCheckout(false, 0), false);
  assert.equal(shouldRedirectEmptyCheckout(true, 0), true);
  assert.equal(shouldRedirectEmptyCheckout(true, 1), false);
});

test("checkout summary calculates line totals, quantity, and subtotal from bag snapshots", () => {
  const secondItem: ShoppingBagItem = {
    ...firstBagItem,
    productId: "product-2",
    variantId: "variant-2",
    productName: "Silk Set",
    sizeType: "CUSTOM",
    sizeLabel: "Made to measure",
    unitPrice: "10.10",
    quantity: 3,
  };
  const summary = buildCheckoutSummary([firstBagItem, secondItem]);

  assert.equal(summary.itemCount, 5);
  assert.deepEqual(summary.lines.map((line) => line.lineSubtotalCents), [2_500_050, 3_030]);
  assert.equal(summary.subtotalCents, 2_503_080);
  assert.equal(summary.lines[1]?.sizeType, "CUSTOM");
});
