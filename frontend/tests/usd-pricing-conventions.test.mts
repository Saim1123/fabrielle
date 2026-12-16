import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = new URL("../", import.meta.url);

async function source(path: string): Promise<string> {
  return readFile(fileURLToPath(new URL(path, root)), "utf8");
}

test("admin product creation and editing explicitly label product prices as USD", async () => {
  const [create, edit] = await Promise.all([
    source("app/admin/products/new/product-create-form.tsx"),
    source("app/admin/products/editor/product-information-form.tsx"),
  ]);

  for (const contents of [create, edit]) {
    assert.match(contents, /Base price \(USD\)/);
    assert.match(contents, /Compare-at price \(USD\)/);
    assert.match(contents, /<span aria-hidden="true">USD<\/span>/g);
  }
  assert.doesNotMatch(create, /PKR/);
  assert.match(edit, /existing stored amounts have not been verified/);
  assert.match(edit, /Confirm their source currency before changing a price/);
});

test("admin listing keeps legacy prices currency-neutral and variant inputs label new values USD", async () => {
  const [listing, variants] = await Promise.all([
    source("app/admin/products/product-listing.tsx"),
    source("app/admin/products/editor/product-variant-manager.tsx"),
  ]);

  assert.match(listing, /Stored amount \(currency unverified\)/);
  assert.match(listing, /formatUnverifiedAmount\(product\.price\)/);
  assert.match(listing, /Their currency has not been verified/);
  assert.match(variants, /Price override \(USD\)/);
  assert.match(variants, /formatUnverifiedAmount\(value\)/);
  assert.match(variants, /Verify their original currency/);
  assert.match(variants, /Stored override \(currency unverified\)/);
  assert.match(variants, /<span aria-hidden="true">USD<\/span>/);
});

test("all public product and checkout surfaces use the shared USD formatter", async () => {
  const paths = [
    "app/page.tsx",
    "app/catalog-browse-ui.tsx",
    "app/products/[slug]/product-detail-experience.tsx",
    "app/bag/bag-content.tsx",
    "app/checkout/checkout-content.tsx",
    "app/checkout/review/review-content.tsx",
  ];
  const contents = await Promise.all(paths.map(source));

  for (const content of contents) {
    assert.match(content, /@\/lib\/currency\.mts/);
    assert.match(content, /formatUsd/);
  }
  for (const path of paths.slice(3)) {
    const content = await source(path);
    assert.match(content, /formatUsdCents/);
  }
});
