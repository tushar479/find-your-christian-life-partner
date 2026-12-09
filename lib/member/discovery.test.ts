import assert from "node:assert/strict";
import test from "node:test";
import {
  parseDiscoveryProfileDetail,
  parseDiscoveryProfiles,
} from "./discovery";

const profileId = "76400000-0000-4000-8000-000000000001";
const photoId = "76300000-0000-4000-8000-000000000001";

test("discovery search accepts only the allowlisted profile projection", () => {
  const parsed = parseDiscoveryProfiles([
    {
      profile_id: profileId,
      display_first_name: "Member",
      age: 35,
      gender: "female",
      country_code: "IN",
      state_province: "Punjab",
      city: "Amritsar",
      education_level: "bachelors_degree",
      occupation_category: "education",
      denomination_code: "baptist",
      baptized: true,
      primary_photo_id: photoId,
      user_id: "private",
      phone_number: "private",
    },
  ]);

  assert.deepEqual(parsed, [
    {
      profileId,
      displayFirstName: "Member",
      age: 35,
      gender: "female",
      countryCode: "IN",
      stateProvince: "Punjab",
      city: "Amritsar",
      educationLevel: "bachelors_degree",
      occupationCategory: "education",
      denominationCode: "baptist",
      baptized: true,
      primaryPhotoId: photoId,
    },
  ]);
});

test("discovery search rejects malformed identifiers and ages", () => {
  assert.equal(
    parseDiscoveryProfiles([
      {
        profile_id: "not-a-uuid",
        display_first_name: "Member",
        age: 35,
        gender: "female",
        country_code: "IN",
        state_province: null,
        city: null,
        education_level: null,
        occupation_category: null,
        denomination_code: null,
        baptized: null,
        primary_photo_id: null,
      },
    ]),
    null,
  );
});

test("profile detail omits unexpected private fields", () => {
  const parsed = parseDiscoveryProfileDetail([
    {
      profile_id: profileId,
      display_first_name: "Member",
      age: 35,
      gender: "female",
      country_code: "IN",
      state_province: null,
      city: null,
      education_level: null,
      occupation_category: null,
      denomination_code: null,
      baptized: null,
      height_cm: null,
      marital_status: null,
      faith_importance: null,
      field_of_study: null,
      occupation_title: null,
      mother_tongue_code: null,
      languages: [],
      willing_to_relocate: null,
      approved_photo_ids: [photoId],
      storage_path: "private",
      phone_number: "private",
    },
  ]);

  assert.deepEqual(parsed?.approvedPhotoIds, [photoId]);
  assert.equal(parsed && "storage_path" in parsed, false);
  assert.equal(parsed && "phone_number" in parsed, false);
});
