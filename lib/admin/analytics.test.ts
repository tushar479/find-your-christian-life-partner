import assert from "node:assert/strict";
import { test } from "node:test";
import {
  loadAdminDashboardAnalytics,
  parseAdminDashboardAnalytics,
} from "./analytics";

const validPayload = {
  members: {
    total_registered: "125",
    active_accounts: "80",
    active_paid_members: "24",
    pending_profile_approval: "6",
    suspended_members: "2",
    deletion_requests: "1",
    deleted_accounts: "3",
    registrations_last_7_days: "8",
    registrations_last_30_days: "21",
  },
  memberships: {
    active_paid_memberships: "24",
    expired_memberships: "12",
    expiring_within_30_days: "4",
  },
  payments: {
    successful_payments: "51",
    gross_successful_membership_collections: [
      { currency: "CAD", amount_minor: "125000" },
      { currency: "USD", amount_minor: "840000" },
    ],
    recorded_refunds: [{ currency: "USD", amount_minor: "15000" }],
    pending_country_mismatch_reviews: "2",
  },
};

test("parses complete aggregate analytics and per-currency totals", () => {
  const result = parseAdminDashboardAnalytics(validPayload);

  assert.ok(result);
  assert.equal(result.members.totalRegistered, "125");
  assert.equal(result.members.activePaidMembers, "24");
  assert.equal(result.memberships.expiringWithin30Days, "4");
  assert.deepEqual(result.payments.grossSuccessfulMembershipCollections, [
    { currency: "CAD", amountMinor: "125000" },
    { currency: "USD", amountMinor: "840000" },
  ]);
  assert.deepEqual(result.payments.recordedRefunds, [
    { currency: "USD", amountMinor: "15000" },
  ]);
});

test("rejects incomplete or unsafe aggregate results instead of showing zeroes", () => {
  assert.equal(parseAdminDashboardAnalytics(null), null);
  assert.equal(
    parseAdminDashboardAnalytics({
      ...validPayload,
      members: { ...validPayload.members, total_registered: "-1" },
    }),
    null,
  );
  assert.equal(
    parseAdminDashboardAnalytics({
      ...validPayload,
      memberships: { ...validPayload.memberships, active_paid_memberships: "23" },
    }),
    null,
  );
  assert.equal(
    parseAdminDashboardAnalytics({
      ...validPayload,
      payments: {
        ...validPayload.payments,
        recorded_refunds: [{ currency: "US", amount_minor: "10" }],
      },
    }),
    null,
  );
});

test("reports RPC failures as unavailable without leaking their message", async () => {
  const originalError = console.error;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => logged.push(args);

  try {
    const result = await loadAdminDashboardAnalytics(async () => ({
        data: null,
        error: {
          code: "42501",
          message: "private diagnostic marker",
          details: "sensitive database detail",
        },
      }));

    assert.equal(result, null);
    assert.equal(JSON.stringify(logged).includes("42501"), true);
    assert.equal(JSON.stringify(logged).includes("private diagnostic marker"), false);
    assert.equal(JSON.stringify(logged).includes("sensitive database detail"), false);
  } finally {
    console.error = originalError;
  }
});

test("reports malformed RPC payloads as unavailable", async () => {
  const originalError = console.error;
  console.error = () => undefined;

  try {
    const result = await loadAdminDashboardAnalytics(async () => ({
      data: { members: {} },
      error: null,
    }));
    assert.equal(result, null);
  } finally {
    console.error = originalError;
  }
});
