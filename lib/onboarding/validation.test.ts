import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMPTY_PREFERENCES_FORM,
  validateLocationForm,
  validatePreferencesForm,
  type LocationFormValues,
} from "./validation";

function completeLocation(
  overrides: Partial<LocationFormValues> = {},
): LocationFormValues {
  return {
    country_code: "CA",
    state_province: "Ontario",
    city: "Toronto",
    is_of_indian_origin: "true",
    indian_state_or_region: "",
    indian_city_or_region_of_origin: "",
    ...overrides,
  };
}

test("Indian origin Yes accepts blank optional origin details", () => {
  const result = validateLocationForm(completeLocation(), {
    requireSubmissionFields: true,
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.is_of_indian_origin, true);
    assert.equal(result.value.indian_state_or_region, null);
    assert.equal(result.value.indian_city_or_region_of_origin, null);
  }
});

test("Indian origin Yes accepts populated optional origin details", () => {
  const result = validateLocationForm(
    completeLocation({
      indian_state_or_region: "Kerala",
      indian_city_or_region_of_origin: "Kochi",
    }),
    { requireSubmissionFields: true },
  );

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.indian_state_or_region, "Kerala");
    assert.equal(result.value.indian_city_or_region_of_origin, "Kochi");
  }
});

test("Indian origin No accepts blank optional origin details", () => {
  const result = validateLocationForm(
    completeLocation({ is_of_indian_origin: "false" }),
    { requireSubmissionFields: true },
  );

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.is_of_indian_origin, false);
    assert.equal(result.value.indian_state_or_region, null);
    assert.equal(result.value.indian_city_or_region_of_origin, null);
  }
});

test("submission requires all residence fields and the origin answer", () => {
  const missingFields = [
    "country_code",
    "state_province",
    "city",
    "is_of_indian_origin",
  ] as const;

  for (const field of missingFields) {
    const result = validateLocationForm(
      completeLocation({ [field]: "" }),
      { requireSubmissionFields: true },
    );

    assert.equal(result.ok, false, `${field} is required`);
    if (!result.ok) {
      assert.ok(result.errors[field], `${field} receives actionable guidance`);
    }
  }
});

test("incomplete residence fields remain saveable as an exit draft", () => {
  const result = validateLocationForm({
    country_code: "",
    state_province: "",
    city: "",
    is_of_indian_origin: "",
    indian_state_or_region: "",
    indian_city_or_region_of_origin: "",
  });

  assert.equal(result.ok, true);
});

test("partner preferences submission requires both age bounds and faith expectations", () => {
  const result = validatePreferencesForm(EMPTY_PREFERENCES_FORM, {
    requireSubmissionFields: true,
  });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.errors.minimum_age, "Choose a minimum age before continuing.");
    assert.equal(result.errors.maximum_age, "Choose a maximum age before continuing.");
    assert.equal(
      result.errors.faith_expectations,
      "Add your faith expectations before continuing.",
    );
  }
});

test("the 18-to-100 any-adult range is accepted for submission", () => {
  const result = validatePreferencesForm(
    {
      ...EMPTY_PREFERENCES_FORM,
      minimum_age: "18",
      maximum_age: "100",
      faith_expectations: "A shared Christian faith is important to me.",
    },
    { requireSubmissionFields: true },
  );

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.minimum_age, 18);
    assert.equal(result.value.maximum_age, 100);
    assert.equal(
      result.value.faith_expectations,
      "A shared Christian faith is important to me.",
    );
  }
});

test("submission rejects a one-sided age range", () => {
  const result = validatePreferencesForm(
    {
      ...EMPTY_PREFERENCES_FORM,
      minimum_age: "18",
      faith_expectations: "A shared Christian faith is important to me.",
    },
    { requireSubmissionFields: true },
  );

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.errors.maximum_age, "Choose a maximum age before continuing.");
  }
});

test("incomplete preferences can still be saved when exiting a draft", () => {
  const result = validatePreferencesForm(EMPTY_PREFERENCES_FORM);

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.minimum_age, null);
    assert.equal(result.value.maximum_age, null);
    assert.equal(result.value.faith_expectations, null);
  }
});
