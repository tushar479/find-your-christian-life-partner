import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EFFECTIVE_START_BUFFER_MS,
  validatePricingForm,
} from "./pricing-validation";

const now = Date.parse("2026-12-08T19:00:00.000Z");
const validFields: Record<string, string> = {
  regionCode: "IN",
  currency: "INR",
  annualPrice: "100.00",
  enabled: "on",
  effectiveFrom: "2026-12-08T19:20:00.000Z",
  effectiveUntil: "",
  discountType: "none",
  discountValue: "",
  reasonCode: "development_test_price",
  confirm: "on",
};

function formData(overrides: Record<string, string> = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries({
    ...validFields,
    ...overrides,
  })) {
    form.set(name, value);
  }
  return form;
}

test("validates ISO country and region-specific currency", () => {
  assert.deepEqual(
    validatePricingForm(
      formData({ regionCode: "ZZ" }),
      now,
      true,
    ),
    {
      ok: false,
      message: "Choose a supported country or DEFAULT region.",
    },
  );

  for (const [regionCode, currency] of [
    ["CA", "CAD"],
    ["US", "USD"],
    ["GB", "USD"],
    ["DEFAULT", "USD"],
  ]) {
    assert.equal(
      validatePricingForm(
        formData({ regionCode, currency }),
        now,
        true,
      ).ok,
      true,
    );
  }
  assert.deepEqual(
    validatePricingForm(
      formData({ currency: "USD" }),
      now,
      true,
    ),
    {
      ok: false,
      message: "Choose INR for this region.",
    },
  );
});

test("parses annual price exactly in minor units and rejects invalid amounts", () => {
  const result = validatePricingForm(formData(), now, true);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.annualPriceMinor, "10000");
    assert.equal(result.value.preview.annualPrice, "INR 100.00");
  }

  for (const annualPrice of ["0", "-1", "100.001"]) {
    assert.equal(
      validatePricingForm(formData({ annualPrice }), now, true).ok,
      false,
    );
  }
});

test("validates fixed amount discounts and keeps a positive payable amount", () => {
  const valid = validatePricingForm(
    formData({
      discountType: "fixed_minor",
      discountValue: "10.00",
    }),
    now,
    true,
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.discountType, "fixed_minor");
    assert.equal(valid.value.discountValue, "1000");
    assert.equal(valid.value.preview.discount, "INR 10.00 off");
    assert.equal(valid.value.preview.finalPrice, "INR 90.00");
  }

  for (const discountValue of ["0", "100.00", "100.01"]) {
    assert.equal(
      validatePricingForm(
        formData({ discountType: "fixed_minor", discountValue }),
        now,
        true,
      ).ok,
      false,
    );
  }
});

test("converts percentage discounts to basis points with database rounding", () => {
  const tenPercent = validatePricingForm(
    formData({
      discountType: "basis_points",
      discountValue: "10",
    }),
    now,
    true,
  );
  assert.equal(tenPercent.ok, true);
  if (tenPercent.ok) {
    assert.equal(tenPercent.value.discountValue, "1000");
    assert.equal(tenPercent.value.preview.discount, "10% (INR 10.00 off)");
    assert.equal(tenPercent.value.preview.finalPrice, "INR 90.00");
  }

  const fractionalPercent = validatePricingForm(
    formData({
      annualPrice: "1.00",
      discountType: "basis_points",
      discountValue: "10.05",
    }),
    now,
    true,
  );
  assert.equal(fractionalPercent.ok, true);
  if (fractionalPercent.ok) {
    assert.equal(fractionalPercent.value.discountValue, "1005");
    assert.equal(fractionalPercent.value.preview.discount, "10.05% (INR 0.10 off)");
    assert.equal(fractionalPercent.value.preview.finalPrice, "INR 0.90");
  }

  for (const discountValue of ["0", "100", "100.01", "-1"]) {
    assert.equal(
      validatePricingForm(
        formData({ discountType: "basis_points", discountValue }),
        now,
        true,
      ).ok,
      false,
    );
  }
});

test("requires future UTC effective windows and explicit save confirmation", () => {
  assert.equal(EFFECTIVE_START_BUFFER_MS, 600_000);
  assert.equal(
    validatePricingForm(
      formData({ effectiveFrom: "2026-12-08T19:05:00.000Z" }),
      now,
      true,
    ).ok,
    false,
  );
  assert.equal(
    validatePricingForm(
      formData({
        effectiveFrom: "2026-12-08T19:20:00.000Z",
        effectiveUntil: "2026-12-08T19:10:00.000Z",
      }),
      now,
      true,
    ).ok,
    false,
  );
  assert.deepEqual(
    validatePricingForm(formData({ confirm: "" }), now, true),
    {
      ok: false,
      message: "Confirm the new pricing version before saving it.",
    },
  );
});
