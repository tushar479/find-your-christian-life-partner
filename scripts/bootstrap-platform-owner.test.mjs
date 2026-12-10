import assert from "node:assert/strict";
import test from "node:test";
import { validateBootstrapConfig } from "./bootstrap-platform-owner-config.mjs";

const expectedProjectRef = "abcdefghijklmnopqrst";
const validConfig = {
  F3_BOOTSTRAP_CONFIRM_TARGET: "dev",
  NEXT_PUBLIC_SUPABASE_URL: `https://${expectedProjectRef}.supabase.co`,
  SUPABASE_SECRET_KEY: "test-secret",
  F3_EXPECTED_SUPABASE_PROJECT_REF: expectedProjectRef,
  F3_PLATFORM_OWNER_USER_ID: "81500000-0000-4000-8000-000000000001",
};

test("accepts the explicitly expected hosted Supabase project reference", () => {
  const config = validateBootstrapConfig(validConfig);

  assert.equal(config.supabaseUrl, validConfig.NEXT_PUBLIC_SUPABASE_URL);
  assert.equal(config.ownerUserId, validConfig.F3_PLATFORM_OWNER_USER_ID);
});

test("rejects a project reference that differs from the expected reference", () => {
  assert.throws(
    () =>
      validateBootstrapConfig({
        ...validConfig,
        NEXT_PUBLIC_SUPABASE_URL: "https://zyxwvutsrqponmlkjihg.supabase.co",
      }),
    /does not match the expected project/,
  );
});

test("rejects malformed Supabase URLs", () => {
  assert.throws(
    () =>
      validateBootstrapConfig({
        ...validConfig,
        NEXT_PUBLIC_SUPABASE_URL: "not a URL",
      }),
    /valid Supabase project URL/,
  );
});

test("requires an explicit expected project reference", () => {
  assert.throws(
    () =>
      validateBootstrapConfig({
        ...validConfig,
        F3_EXPECTED_SUPABASE_PROJECT_REF: undefined,
      }),
    /F3_EXPECTED_SUPABASE_PROJECT_REF/,
  );
});

test("rejects localhost and custom Supabase hosts", () => {
  for (const url of [
    "http://localhost:54321",
    "https://supabase.example.com",
  ]) {
    assert.throws(
      () =>
        validateBootstrapConfig({
          ...validConfig,
          NEXT_PUBLIC_SUPABASE_URL: url,
        }),
      /hosted Supabase project URL/,
    );
  }
});

test("requires explicit development confirmation", () => {
  assert.throws(
    () =>
      validateBootstrapConfig({
        ...validConfig,
        F3_BOOTSTRAP_CONFIRM_TARGET: undefined,
      }),
    /F3_BOOTSTRAP_CONFIRM_TARGET=dev/,
  );
});

test("requires an owner UUID", () => {
  assert.throws(
    () =>
      validateBootstrapConfig({
        ...validConfig,
        F3_PLATFORM_OWNER_USER_ID: undefined,
      }),
    /F3_PLATFORM_OWNER_USER_ID/,
  );
});

test("rejects an invalid owner UUID", () => {
  assert.throws(
    () =>
      validateBootstrapConfig({
        ...validConfig,
        F3_PLATFORM_OWNER_USER_ID: "not-a-uuid",
      }),
    /existing administrator UUID/,
  );
});
