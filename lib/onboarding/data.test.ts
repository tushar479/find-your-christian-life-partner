import assert from "node:assert/strict";
import { test } from "node:test";
import { getResumeDestination } from "./data";

const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function completeRows() {
  return {
    profiles: {
      display_first_name: "Test",
      date_of_birth: "1985-01-01",
      gender: "female",
      height_cm: 165,
      marital_status: "never_married",
      country_code: "CA",
      state_province: "Ontario",
      city: "Toronto",
      is_of_indian_origin: false,
      indian_state_or_region: null,
      indian_city_or_region_of_origin: null,
      christian_faith_confirmed: true,
      denomination_code: "baptist",
      denomination_other: null,
      baptized: true,
      faith_importance: "very_important",
      faith_journey: "A test faith journey.",
      church_attendance_status: "yes",
      church_name: "Test Church",
      church_country_code: "CA",
      church_state_province: "Ontario",
      church_city: "Toronto",
      years_at_church: 5,
      attendance_frequency: "weekly",
      ministry_involvement: false,
      ministry_description: null,
      education_level: "bachelors",
      education_details: null,
      field_of_study: null,
      occupation_category: "professional",
      occupation_title: "Engineer",
      employment_status: "employed",
      mother_tongue_code: "en",
      languages: [],
      about_me: "A test profile.",
      christian_family_background: null,
      parents_christian: false,
      number_of_siblings: null,
      family_location: null,
      family_description: null,
      family_values: null,
      willing_to_relocate: "yes",
      smoking: "never",
      alcohol_use: "never",
      has_children: false,
      number_of_children: null,
      children_living_with_member: null,
    },
    private_contacts: {
      legal_first_name: "Test",
      legal_middle_name: null,
      legal_last_name: "Member",
      phone_country_iso: "CA",
      phone_country_code: "+1",
      phone_number: "4165550101",
      phone_e164: "+14165550101",
    },
    partner_preferences: {
      minimum_age: 18,
      maximum_age: 100,
      preferred_country_codes: [],
      preferred_states_provinces: [],
      preferred_denomination_codes: [],
      baptized_partner_requirement: null,
      preferred_marital_statuses: [],
      preferred_education_levels: [],
      preferred_language_codes: [],
      relocation_expectation: null,
      faith_expectations: "A shared Christian faith is important to me.",
      other_preferences: null,
    },
  };
}

function createSupabase(rows: ReturnType<typeof completeRows>) {
  return {
    from(table: keyof typeof rows) {
      const query = {
        select() {
          return query;
        },
        eq() {
          return query;
        },
        async maybeSingle() {
          return { data: rows[table], error: null };
        },
      };
      return query;
    },
  } as unknown as Parameters<typeof getResumeDestination>[0];
}

test("complete database-required profile fields route to review", async () => {
  const destination = await getResumeDestination(
    createSupabase(completeRows()),
    userId,
  );

  assert.deepEqual(destination, { ok: true, values: "/onboarding/review" });
});

const incompleteCases: Array<{
  name: string;
  section: keyof ReturnType<typeof completeRows>;
  field: string;
  value: unknown;
  destination: string;
}> = [
  {
    name: "members must be at least 18",
    section: "profiles",
    field: "date_of_birth",
    value: "2010-01-01",
    destination: "/onboarding/basic",
  },
  {
    name: "the saved mobile number needs its normalized E.164 value",
    section: "private_contacts",
    field: "phone_e164",
    value: null,
    destination: "/onboarding/basic",
  },
  {
    name: "members need a country of residence",
    section: "profiles",
    field: "country_code",
    value: null,
    destination: "/onboarding/location",
  },
  {
    name: "members need a state or province of residence",
    section: "profiles",
    field: "state_province",
    value: null,
    destination: "/onboarding/location",
  },
  {
    name: "members need a city of residence",
    section: "profiles",
    field: "city",
    value: null,
    destination: "/onboarding/location",
  },
  {
    name: "members must answer the Indian-origin question",
    section: "profiles",
    field: "is_of_indian_origin",
    value: null,
    destination: "/onboarding/location",
  },
  {
    name: "Christian faith confirmation is required",
    section: "profiles",
    field: "christian_faith_confirmed",
    value: false,
    destination: "/onboarding/faith",
  },
  {
    name: "faith journey is required",
    section: "profiles",
    field: "faith_journey",
    value: " ",
    destination: "/onboarding/faith",
  },
  {
    name: "attending members need church attendance frequency",
    section: "profiles",
    field: "attendance_frequency",
    value: null,
    destination: "/onboarding/church",
  },
  {
    name: "attending members must answer about ministry involvement",
    section: "profiles",
    field: "ministry_involvement",
    value: null,
    destination: "/onboarding/church",
  },
  {
    name: "members need employment status",
    section: "profiles",
    field: "employment_status",
    value: null,
    destination: "/onboarding/education",
  },
  {
    name: "members need lifestyle selections",
    section: "profiles",
    field: "willing_to_relocate",
    value: null,
    destination: "/onboarding/family",
  },
  {
    name: "members must answer about smoking",
    section: "profiles",
    field: "smoking",
    value: null,
    destination: "/onboarding/family",
  },
  {
    name: "members must answer about alcohol use",
    section: "profiles",
    field: "alcohol_use",
    value: null,
    destination: "/onboarding/family",
  },
  {
    name: "members who have children need child details",
    section: "profiles",
    field: "has_children",
    value: true,
    destination: "/onboarding/family",
  },
  {
    name: "minimum age is required",
    section: "partner_preferences",
    field: "minimum_age",
    value: null,
    destination: "/onboarding/preferences",
  },
  {
    name: "maximum age is required",
    section: "partner_preferences",
    field: "maximum_age",
    value: null,
    destination: "/onboarding/preferences",
  },
  {
    name: "faith expectations are required",
    section: "partner_preferences",
    field: "faith_expectations",
    value: null,
    destination: "/onboarding/preferences",
  },
];

const indianBackgroundCases = [
  {
    name: "Yes with both optional origin details blank",
    values: {
      is_of_indian_origin: true,
      indian_state_or_region: null,
      indian_city_or_region_of_origin: null,
    },
  },
  {
    name: "Yes with optional origin details populated",
    values: {
      is_of_indian_origin: true,
      indian_state_or_region: "Kerala",
      indian_city_or_region_of_origin: "Kochi",
    },
  },
  {
    name: "No with optional origin details blank",
    values: {
      is_of_indian_origin: false,
      indian_state_or_region: null,
      indian_city_or_region_of_origin: null,
    },
  },
] as const;

for (const testCase of indianBackgroundCases) {
  test(`Indian background readiness accepts ${testCase.name}`, async () => {
    const rows = completeRows();
    Object.assign(rows.profiles, testCase.values);

    const destination = await getResumeDestination(createSupabase(rows), userId);

    assert.deepEqual(destination, { ok: true, values: "/onboarding/review" });
  });
}

for (const incompleteCase of incompleteCases) {
  test(`incomplete profile routes to the right section: ${incompleteCase.name}`, async () => {
    const rows = completeRows();
    Object.assign(rows[incompleteCase.section], {
      [incompleteCase.field]: incompleteCase.value,
    });

    const destination = await getResumeDestination(createSupabase(rows), userId);

    assert.deepEqual(destination, {
      ok: true,
      values: incompleteCase.destination,
    });
  });
}
