import assert from "node:assert/strict";
import test from "node:test";
import { normalizeInternationalPhone } from "./normalization";
import {
  getPhoneCountryCallingCode,
  isSupportedPhoneCountry,
  PHONE_COUNTRY_OPTIONS,
} from "./countries";

test("normalizes an Indian national number", () => {
  const result = normalizeInternationalPhone("IN", "98765 43210");
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.value, {
      phone_country_iso: "IN",
      phone_country_code: "+91",
      phone_number: "9876543210",
      phone_e164: "+919876543210",
    });
  }
});

test("preserves separate Canada and United States country context", () => {
  const canada = normalizeInternationalPhone("CA", "4165550100");
  const unitedStates = normalizeInternationalPhone("US", "2025550100");

  assert.equal(canada.ok, true);
  assert.equal(unitedStates.ok, true);
  if (canada.ok && unitedStates.ok) {
    assert.equal(canada.value.phone_country_iso, "CA");
    assert.equal(unitedStates.value.phone_country_iso, "US");
    assert.equal(canada.value.phone_country_code, "+1");
    assert.equal(unitedStates.value.phone_country_code, "+1");
  }
});

test("rejects an invalid country-specific number", () => {
  const result = normalizeInternationalPhone("IN", "123");
  assert.equal(result.ok, false);
});

test("rejects a valid number for a different selected country", () => {
  const result = normalizeInternationalPhone("US", "4165550123");
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(
      result.errors.phone_number,
      "Enter a valid mobile number for the selected country.",
    );
  }
});

test("rejects unsupported country codes", () => {
  const result = normalizeInternationalPhone("ZZ", "4165550123");
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.errors.phone_country_iso, "Choose a supported country.");
  }
});

test("filters residence regions unsupported for phone numbers", () => {
  assert.equal(isSupportedPhoneCountry("AQ"), false);
  assert.equal(getPhoneCountryCallingCode("AQ"), null);
  assert.equal(
    PHONE_COUNTRY_OPTIONS.some((country) => country.value === "AQ"),
    false,
  );
  assert.equal(
    normalizeInternationalPhone("AQ", "4165550123").ok,
    false,
  );
});

test("uses a fixed phone-country label independent of runtime locale data", () => {
  const falklandIslands = PHONE_COUNTRY_OPTIONS.find(
    (country) => country.value === "FK",
  );
  assert.equal(falklandIslands?.label, "Falkland Islands (+500)");
});
