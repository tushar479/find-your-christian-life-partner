import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getIntegrationStatuses,
  maskIdentifier,
} from "./integration-status";

test("configuration values report pending verification without exposing secrets", () => {
  const env = {
    STRIPE_SECRET_KEY: "sk_test_secret_marker_123",
    STRIPE_ACCOUNT_ID: "acct_1234567890",
    STRIPE_WEBHOOK_SECRET: "whsec_secret_marker",
    TWILIO_ACCOUNT_SID: "AC12345678901234567890123456789012",
    TWILIO_API_KEY_SID: "SK12345678901234567890123456789012",
    TWILIO_API_KEY_SECRET: "twilio_secret_marker",
    TWILIO_VERIFY_SERVICE_SID: "VA12345678901234567890123456789012",
    NEXT_PUBLIC_SUPABASE_URL: "https://project.example.test",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "publishable_marker",
  };
  const result = getIntegrationStatuses(env);
  const serialized = JSON.stringify(result);

  assert.equal(result[0].status, "Configured — verification pending");
  assert.ok(result[0].details.includes("Sandbox key prefix detected"));
  assert.ok(result[1].details.includes("OTP verification only; SMS notification delivery is not configured."));
  assert.equal(serialized.includes("secret_marker"), false);
  assert.equal(serialized.includes("sk_test_secret_marker"), false);
  assert.equal(serialized.includes(env.STRIPE_ACCOUNT_ID), false);
  assert.ok(result[0].details.includes("Account ID: ac••••7890"));
  assert.ok(result[0].details.includes("Last successful verification: not recorded."));
  assert.equal(serialized.includes("whsec_secret_marker"), false);
  assert.equal(serialized.includes(env.TWILIO_ACCOUNT_SID), false);
  assert.equal(serialized.includes(env.TWILIO_API_KEY_SID), false);
  assert.equal(serialized.includes(env.TWILIO_VERIFY_SERVICE_SID), false);
  assert.equal(serialized.includes(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY), false);
  assert.equal(maskIdentifier(env.TWILIO_ACCOUNT_SID), "AC••••9012");
});

test("email remains disabled when no delivery provider exists", () => {
  const email = getIntegrationStatuses({}).find((entry) => entry.name === "Email delivery");
  assert.ok(email);
  assert.equal(email.status, "Not configured");
  assert.match(email.details.join(" "), /no email delivery provider/i);
  assert.match(email.details.join(" "), /disabled/i);
});
