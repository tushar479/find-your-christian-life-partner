import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getMembershipCountryCode,
  parseMembershipCheckoutQuote,
} from "./checkout-quote";

const quoteId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function quote(overrides: Record<string, unknown> = {}) {
  return {
    quote_id: quoteId,
    country_code: "CA",
    currency: "CAD",
    term_months: 12,
    base_amount_minor: 14900,
    discount_amount_minor: 2000,
    payable_amount_minor: 12900,
    country_verified: false,
    expires_at: "2026-12-08T20:00:00.000Z",
    ...overrides,
  };
}

test("normalizes supported profile countries and rejects invalid values", () => {
  assert.equal(getMembershipCountryCode(" ca "), "CA");
  assert.equal(getMembershipCountryCode("ZZ"), null);
  assert.equal(getMembershipCountryCode("???"), null);
  assert.equal(getMembershipCountryCode(null), null);
});

test("parses an owned-country annual quote without recalculating its amounts", () => {
  const result = parseMembershipCheckoutQuote(
    [quote()],
    "CA",
    Date.parse("2026-12-08T19:00:00.000Z"),
  );

  assert.equal(result.status, "ready");
  if (result.status === "ready") {
    assert.equal(result.quote.baseAmountMinor, 14900);
    assert.equal(result.quote.discountAmountMinor, 2000);
    assert.equal(result.quote.payableAmountMinor, 12900);
    assert.equal(result.quote.termMonths, 12);
  }
});

test("rejects expired and malformed membership quotes", () => {
  assert.deepEqual(
    parseMembershipCheckoutQuote(
      [quote()],
      "CA",
      Date.parse("2026-12-08T21:00:00.000Z"),
    ),
    { status: "expired" },
  );
  assert.deepEqual(
    parseMembershipCheckoutQuote([quote({ country_code: "US" })], "CA"),
    { status: "invalid" },
  );
});
