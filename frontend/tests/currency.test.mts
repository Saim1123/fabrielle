import assert from "node:assert/strict";
import test from "node:test";

import { formatUnverifiedAmount, formatUsd, formatUsdCents } from "../lib/currency.mts";

test("formats product and variant decimal amounts as USD with cent precision", () => {
  assert.equal(formatUsd("12500"), "$12,500.00");
  assert.equal(formatUsd("12500.5"), "$12,500.50");
  assert.equal(formatUsd("0.01"), "$0.01");
  assert.equal(formatUsd(99999999.99), "$99,999,999.99");
});

test("formats exact integer cents without losing cents to decimal conversion", () => {
  assert.equal(formatUsdCents(1), "$0.01");
  assert.equal(formatUsdCents(10), "$0.10");
  assert.equal(formatUsdCents(123456), "$1,234.56");
  assert.equal(formatUsdCents(2503080), "$25,030.80");
  assert.equal(formatUsdCents(-1), "-$0.01");
});

test("returns a safe placeholder for invalid decimal amounts or unsafe cents", () => {
  assert.equal(formatUsd("not-a-price"), "—");
  assert.equal(formatUsd(Number.NaN), "—");
  assert.equal(formatUsdCents(Number.NaN), "—");
  assert.equal(formatUsdCents(Number.MAX_SAFE_INTEGER + 1), "—");
});

test("formats legacy stored amounts without assigning an unverified currency", () => {
  assert.equal(formatUnverifiedAmount("12500"), "12,500.00");
  assert.equal(formatUnverifiedAmount("not-a-price"), "—");
});
