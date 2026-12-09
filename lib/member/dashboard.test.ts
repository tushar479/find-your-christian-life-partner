import assert from "node:assert/strict";
import test from "node:test";
import {
  canEditPartnerPreferences,
  getDashboardState,
} from "./dashboard";

test("discovery is enabled only for active approved paid members", () => {
  assert.equal(getDashboardState("active", "approved", "active"), "active");
  assert.equal(
    getDashboardState("active", "approved", "expired"),
    "expired",
  );
  assert.equal(
    getDashboardState("pending", "approved", "not_started"),
    "membership_payment_required",
  );
  assert.equal(
    getDashboardState("active", "under_review", "active"),
    "under_review",
  );
  assert.equal(getDashboardState("suspended", "approved", "active"), "suspended");
});

test("partner preferences are editable only in allowed workflow states", () => {
  assert.equal(
    canEditPartnerPreferences("pending", "changes_required", "not_started"),
    true,
  );
  assert.equal(
    canEditPartnerPreferences("active", "approved", "active"),
    true,
  );
  assert.equal(
    canEditPartnerPreferences("active", "approved", "expired"),
    false,
  );
  assert.equal(
    canEditPartnerPreferences("pending", "under_review", "not_started"),
    false,
  );
});
