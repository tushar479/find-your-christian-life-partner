import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePricingHistoryRows } from "./pricing-history";

function historyRow(overrides: Record<string, unknown> = {}) {
  return {
    pricing_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    region_code: "IN",
    currency: "INR",
    term_months: 12,
    annual_price_minor: "10000",
    enabled: true,
    effective_from: "2026-12-08T20:00:00.000Z",
    effective_until: null,
    pricing_version: "2",
    discount_type: "basis_points",
    discount_value: "1000",
    created_by: "sensitive-admin-id",
    last_audit_action: "membership_pricing_version_created",
    last_audit_reason: "development_test_price",
    last_audit_actor: "sensitive-admin-id",
    last_audit_at: "2026-12-08T19:00:00.000Z",
    ...overrides,
  };
}

test("preserves pricing versions and exposes only display-safe history fields", () => {
  const result = parsePricingHistoryRows(
    [historyRow(), historyRow({ pricing_version: "1" })],
    "IN",
  );

  assert.ok(result);
  assert.equal(result.length, 2);
  assert.equal(result[0].version, "2");
  assert.equal(result[0].preview.finalPrice, "INR 90.00");
  assert.equal(result[0].reasonCode, "development_test_price");
  assert.equal("created_by" in result[0], false);
  assert.equal("last_audit_actor" in result[0], false);
});

test("rejects history inconsistent with the selected region or currency", () => {
  assert.equal(
    parsePricingHistoryRows([historyRow({ region_code: "CA" })], "IN"),
    null,
  );
  assert.equal(
    parsePricingHistoryRows([historyRow({ currency: "USD" })], "IN"),
    null,
  );
});
