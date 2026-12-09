import "server-only";

import type { createClient } from "@/lib/supabase/server";
import {
  ALCOHOL_USE_OPTIONS,
  ATTENDANCE_FREQUENCY_OPTIONS,
  BAPTIZED_PARTNER_REQUIREMENT_OPTIONS,
  CHURCH_ATTENDANCE_STATUS_OPTIONS,
  CHILDREN_LIVING_WITH_MEMBER_OPTIONS,
  DENOMINATION_OPTIONS,
  EDUCATION_LEVEL_OPTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  FAITH_IMPORTANCE_OPTIONS,
  GENDER_OPTIONS,
  LANGUAGE_OPTIONS,
  MARITAL_STATUS_OPTIONS,
  OCCUPATION_CATEGORY_OPTIONS,
  RELOCATION_OPTIONS,
  SMOKING_OPTIONS,
  getCountryOptions,
  getOptionLabel,
  type OnboardingOption,
} from "@/lib/onboarding/options";
import {
  EMPTY_BASIC_FORM,
  EMPTY_CHURCH_FORM,
  EMPTY_EDUCATION_FORM,
  EMPTY_FAMILY_FORM,
  EMPTY_FAITH_FORM,
  EMPTY_LOCATION_FORM,
  EMPTY_PREFERENCES_FORM,
  type BasicContactFields,
  type BasicProfileFields,
  type BasicFormValues,
  type ChurchFormValues,
  type ChurchProfileFields,
  type EducationFormValues,
  type EducationProfileFields,
  type FamilyFormValues,
  type FamilyProfileFields,
  type FaithFormValues,
  type FaithProfileFields,
  type LocationProfileFields,
  type LocationFormValues,
  type PartnerPreferencesFields,
  type PreferencesFormValues,
} from "@/lib/onboarding/validation";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
type StepFields = Partial<
  BasicProfileFields &
    BasicContactFields &
    LocationProfileFields &
    FaithProfileFields &
    ChurchProfileFields &
    EducationProfileFields &
    FamilyProfileFields &
    PartnerPreferencesFields
>;
type EditableTable = "profiles" | "private_contacts" | "partner_preferences";

export type DraftLoadResult<T> =
  | { ok: true; values: T }
  | { ok: false };

export type OnboardingResumeRoute =
  | "/onboarding/basic"
  | "/onboarding/location"
  | "/onboarding/faith"
  | "/onboarding/church"
  | "/onboarding/education"
  | "/onboarding/family"
  | "/onboarding/preferences"
  | "/onboarding/review";

export type ProfileReviewData = {
  basic: {
    displayName: string | null;
    age: number | null;
    gender: string | null;
    height: string | null;
    maritalStatus: string | null;
    legalName: string | null;
    mobileNumber: string | null;
  };
  location: {
    country: string | null;
    stateProvince: string | null;
    city: string | null;
    isIndianOrigin: string;
    familyOriginState: string | null;
    familyOriginCity: string | null;
  };
  faith: {
    identifiesAsChristian: string;
    denomination: string | null;
    baptized: string;
    faithImportance: string | null;
    faithJourney: string | null;
  };
  church: {
    currentStatus: string | null;
    isAttending: boolean;
    name: string | null;
    country: string | null;
    stateProvince: string | null;
    city: string | null;
    yearsAttending: string | null;
    attendanceFrequency: string | null;
    ministryInvolvement: string;
    ministryDescription: string | null;
  };
  education: {
    highestEducation: string | null;
    qualification: string | null;
    fieldOfStudy: string | null;
    occupationCategory: string | null;
    occupation: string | null;
    employmentStatus: string | null;
    motherTongue: string | null;
    otherLanguages: string | null;
  };
  family: {
    aboutMe: string | null;
    christianBackground: string | null;
    parentsChristian: string;
    siblings: string | null;
    location: string | null;
    description: string | null;
    values: string | null;
    willingToRelocate: string | null;
    smoking: string | null;
    alcoholUse: string | null;
    hasChildren: string;
    numberOfChildren: string | null;
    childrenLivingWithMember: string | null;
  };
  preferences: {
    ageRange: string;
    countries: string;
    states: string;
    denominations: string;
    baptizedRequirement: string;
    maritalStatuses: string;
    educationLevels: string;
    languages: string;
    relocationExpectation: string;
    faithExpectations: string | null;
    otherPreferences: string | null;
  };
};

const PROFILE_REVIEW_COLUMNS =
  "display_first_name,date_of_birth,gender,height_cm,marital_status,country_code,state_province,city,is_of_indian_origin,indian_state_or_region,indian_city_or_region_of_origin,christian_faith_confirmed,denomination_code,denomination_other,baptized,faith_importance,faith_journey,church_attendance_status,church_name,church_country_code,church_state_province,church_city,years_at_church,attendance_frequency,ministry_involvement,ministry_description,education_level,education_details,field_of_study,occupation_category,occupation_title,employment_status,mother_tongue_code,languages,about_me,christian_family_background,parents_christian,number_of_siblings,family_location,family_description,family_values,willing_to_relocate,smoking,alcohol_use,has_children,number_of_children,children_living_with_member";

function asString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function asNullableText(value: unknown) {
  const text = asString(value).trim();
  return text || null;
}

function asNumberString(value: unknown) {
  return typeof value === "number" ? String(value) : "";
}

function asBooleanString(value: unknown) {
  return typeof value === "boolean" ? String(value) : "";
}

function asStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function optionLabel(
  options: readonly OnboardingOption[],
  value: unknown,
): string | null {
  const code = asNullableText(value);
  return code ? getOptionLabel(options, code) : null;
}

function optionLabels(
  options: readonly OnboardingOption[],
  values: unknown,
): string | null {
  const codes = asStringArray(values);
  return codes.length
    ? codes.map((code) => getOptionLabel(options, code)).join(", ")
    : null;
}

function booleanLabel(value: unknown) {
  if (typeof value !== "boolean") {
    return "Not answered";
  }
  return value ? "Yes" : "No";
}

function calculateAge(dateOfBirth: string | null) {
  if (!dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
    return null;
  }

  const [year, month, day] = dateOfBirth.split("-").map(Number);
  const today = new Date();
  const todayYear = today.getUTCFullYear();
  const todayMonth = today.getUTCMonth() + 1;
  const todayDay = today.getUTCDate();
  const birthday = new Date(Date.UTC(year, month - 1, day));

  if (
    year < 1900 ||
    year > todayYear ||
    birthday.getUTCFullYear() !== year ||
    birthday.getUTCMonth() + 1 !== month ||
    birthday.getUTCDate() !== day
  ) {
    return null;
  }

  let age = todayYear - year;
  if (todayMonth < month || (todayMonth === month && todayDay < day)) {
    age -= 1;
  }

  return age >= 0 ? age : null;
}

function logReadError(table: EditableTable, code: string) {
  console.error("Unable to load onboarding draft.", { table, code });
}

export async function loadProfileReviewData(
  supabase: SupabaseClient,
  userId: string,
): Promise<DraftLoadResult<ProfileReviewData>> {
  const [profileResult, contactResult, preferencesResult] = await Promise.all([
    supabase
      .from("profiles")
      .select(PROFILE_REVIEW_COLUMNS)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("private_contacts")
      .select(
        "legal_first_name,legal_middle_name,legal_last_name,phone_country_iso,phone_country_code,phone_number",
      )
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("partner_preferences")
      .select(
        "minimum_age,maximum_age,preferred_country_codes,preferred_states_provinces,preferred_denomination_codes,baptized_partner_requirement,preferred_marital_statuses,preferred_education_levels,preferred_language_codes,relocation_expectation,faith_expectations,other_preferences",
      )
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (profileResult.error) {
    logReadError("profiles", profileResult.error.code);
    return { ok: false };
  }
  if (contactResult.error) {
    logReadError("private_contacts", contactResult.error.code);
    return { ok: false };
  }
  if (preferencesResult.error) {
    logReadError("partner_preferences", preferencesResult.error.code);
    return { ok: false };
  }

  const profile = profileResult.data;
  const contact = contactResult.data;
  const preferences = preferencesResult.data;
  const countryLabels = new Map<string, string>(
    getCountryOptions().map(({ value, label }) => [value, label]),
  );
  const countryLabel = (value: unknown) => {
    const code = asNullableText(value);
    return code ? countryLabels.get(code) ?? "Not available" : null;
  };
  const legalName = [
    contact?.legal_first_name,
    contact?.legal_middle_name,
    contact?.legal_last_name,
  ]
    .map(asNullableText)
    .filter((name): name is string => name !== null)
    .join(" ");
  const churchStatusCode = asString(profile?.church_attendance_status);
  const isAttendingChurch = churchStatusCode === "yes";
  const motherTongueCode = asString(profile?.mother_tongue_code);
  const otherLanguageCodes = asStringArray(profile?.languages).filter(
    (language) => language !== motherTongueCode,
  );
  const hasChildren = profile?.has_children === true;
  const minimumAge = preferences?.minimum_age;
  const maximumAge = preferences?.maximum_age;
  const hasValidAgeRange =
    typeof minimumAge === "number" &&
    typeof maximumAge === "number" &&
    Number.isInteger(minimumAge) &&
    Number.isInteger(maximumAge) &&
    minimumAge >= 18 &&
    minimumAge <= 100 &&
    maximumAge >= 18 &&
    maximumAge <= 100 &&
    minimumAge <= maximumAge;
  const preferredStates = asStringArray(
    preferences?.preferred_states_provinces,
  )
    .map((state) => state.trim())
    .filter(Boolean);
  const preferredCountries = asStringArray(
    preferences?.preferred_country_codes,
  )
    .map((code) => countryLabel(code) ?? "Not available")
    .join(", ");

  return {
    ok: true,
    values: {
      basic: {
        displayName: asNullableText(profile?.display_first_name),
        age: calculateAge(profile?.date_of_birth ?? null),
        gender: optionLabel(GENDER_OPTIONS, profile?.gender),
        height:
          typeof profile?.height_cm === "number"
            ? `${profile.height_cm} cm`
            : null,
        maritalStatus: optionLabel(
          MARITAL_STATUS_OPTIONS,
          profile?.marital_status,
        ),
        legalName: legalName || null,
        mobileNumber: asNullableText(contact?.phone_number)
          ? [
              asNullableText(contact?.phone_country_code),
              asNullableText(contact?.phone_number),
            ]
              .filter((value): value is string => value !== null)
              .join(" ")
          : null,
      },
      location: {
        country: countryLabel(profile?.country_code),
        stateProvince: asNullableText(profile?.state_province),
        city: asNullableText(profile?.city),
        isIndianOrigin: booleanLabel(profile?.is_of_indian_origin),
        familyOriginState:
          profile?.is_of_indian_origin === true
            ? asNullableText(profile.indian_state_or_region)
            : null,
        familyOriginCity:
          profile?.is_of_indian_origin === true
            ? asNullableText(profile.indian_city_or_region_of_origin)
            : null,
      },
      faith: {
        identifiesAsChristian: booleanLabel(
          profile?.christian_faith_confirmed,
        ),
        denomination:
          profile?.denomination_code === "other"
            ? asNullableText(profile.denomination_other) ?? "Other"
            : optionLabel(DENOMINATION_OPTIONS, profile?.denomination_code),
        baptized: booleanLabel(profile?.baptized),
        faithImportance: optionLabel(
          FAITH_IMPORTANCE_OPTIONS,
          profile?.faith_importance,
        ),
        faithJourney: asNullableText(profile?.faith_journey),
      },
      church: {
        currentStatus: optionLabel(
          CHURCH_ATTENDANCE_STATUS_OPTIONS,
          profile?.church_attendance_status,
        ),
        isAttending: isAttendingChurch,
        name: isAttendingChurch
          ? asNullableText(profile?.church_name)
          : null,
        country: isAttendingChurch
          ? countryLabel(profile?.church_country_code)
          : null,
        stateProvince: isAttendingChurch
          ? asNullableText(profile?.church_state_province)
          : null,
        city: isAttendingChurch
          ? asNullableText(profile?.church_city)
          : null,
        yearsAttending:
          isAttendingChurch && typeof profile?.years_at_church === "number"
            ? String(profile.years_at_church)
            : null,
        attendanceFrequency:
          isAttendingChurch &&
          profile?.attendance_frequency !== "looking_for_church"
            ? optionLabel(
                ATTENDANCE_FREQUENCY_OPTIONS,
                profile?.attendance_frequency,
              )
            : null,
        ministryInvolvement: isAttendingChurch
          ? booleanLabel(profile?.ministry_involvement)
          : "Not answered",
        ministryDescription:
          isAttendingChurch && profile?.ministry_involvement === true
            ? asNullableText(profile?.ministry_description)
            : null,
      },
      education: {
        highestEducation: optionLabel(
          EDUCATION_LEVEL_OPTIONS,
          profile?.education_level,
        ),
        qualification: asNullableText(profile?.education_details),
        fieldOfStudy: asNullableText(profile?.field_of_study),
        occupationCategory: optionLabel(
          OCCUPATION_CATEGORY_OPTIONS,
          profile?.occupation_category,
        ),
        occupation: asNullableText(profile?.occupation_title),
        employmentStatus: optionLabel(
          EMPLOYMENT_STATUS_OPTIONS,
          profile?.employment_status,
        ),
        motherTongue: optionLabel(LANGUAGE_OPTIONS, motherTongueCode),
        otherLanguages: optionLabels(LANGUAGE_OPTIONS, otherLanguageCodes),
      },
      family: {
        aboutMe: asNullableText(profile?.about_me),
        christianBackground: asNullableText(
          profile?.christian_family_background,
        ),
        parentsChristian: booleanLabel(profile?.parents_christian),
        siblings:
          typeof profile?.number_of_siblings === "number"
            ? String(profile.number_of_siblings)
            : null,
        location: asNullableText(profile?.family_location),
        description: asNullableText(profile?.family_description),
        values: asNullableText(profile?.family_values),
        willingToRelocate: optionLabel(
          RELOCATION_OPTIONS,
          profile?.willing_to_relocate,
        ),
        smoking: optionLabel(SMOKING_OPTIONS, profile?.smoking),
        alcoholUse: optionLabel(ALCOHOL_USE_OPTIONS, profile?.alcohol_use),
        hasChildren: booleanLabel(profile?.has_children),
        numberOfChildren:
          hasChildren && typeof profile?.number_of_children === "number"
            ? String(profile.number_of_children)
            : null,
        childrenLivingWithMember:
          hasChildren && profile?.children_living_with_member
            ? optionLabel(
                CHILDREN_LIVING_WITH_MEMBER_OPTIONS,
                profile.children_living_with_member,
              )
            : null,
      },
      preferences: {
        ageRange: hasValidAgeRange
          ? minimumAge === 18 && maximumAge === 100
            ? "Any adult age (18 to 100)"
            : `${minimumAge} to ${maximumAge}`
          : "Not provided",
        countries: preferredCountries || "No preference",
        states: preferredStates.length
          ? preferredStates.join(", ")
          : "No preference",
        denominations:
          optionLabels(
            DENOMINATION_OPTIONS,
            preferences?.preferred_denomination_codes,
          ) ?? "No preference",
        baptizedRequirement:
          optionLabel(
            BAPTIZED_PARTNER_REQUIREMENT_OPTIONS,
            preferences?.baptized_partner_requirement,
          ) ?? "No preference",
        maritalStatuses:
          optionLabels(
            MARITAL_STATUS_OPTIONS,
            preferences?.preferred_marital_statuses,
          ) ?? "No preference",
        educationLevels:
          optionLabels(
            EDUCATION_LEVEL_OPTIONS,
            preferences?.preferred_education_levels,
          ) ?? "No preference",
        languages:
          optionLabels(
            LANGUAGE_OPTIONS,
            preferences?.preferred_language_codes,
          ) ?? "No preference",
        relocationExpectation:
          optionLabel(RELOCATION_OPTIONS, preferences?.relocation_expectation) ??
          "No preference",
        faithExpectations: asNullableText(preferences?.faith_expectations),
        otherPreferences: asNullableText(preferences?.other_preferences),
      },
    },
  };
}

type BasicDraftValues = BasicFormValues & {
  phone_country_code: string;
  phone_e164: string;
};

export async function loadBasicDraft(
  supabase: SupabaseClient,
  userId: string,
): Promise<DraftLoadResult<BasicDraftValues>> {
  const [profileResult, contactResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_first_name,date_of_birth,gender,height_cm,marital_status")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("private_contacts")
      .select(
        "legal_first_name,legal_middle_name,legal_last_name,phone_country_iso,phone_country_code,phone_number,phone_e164",
      )
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (profileResult.error) {
    logReadError("profiles", profileResult.error.code);
    return { ok: false };
  }
  if (contactResult.error) {
    logReadError("private_contacts", contactResult.error.code);
    return { ok: false };
  }

  const profile = profileResult.data;
  const contact = contactResult.data;

  return {
    ok: true,
    values: {
      ...EMPTY_BASIC_FORM,
      legal_first_name: asString(contact?.legal_first_name),
      legal_middle_name: asString(contact?.legal_middle_name),
      legal_last_name: asString(contact?.legal_last_name),
      display_first_name: asString(profile?.display_first_name),
      date_of_birth: asString(profile?.date_of_birth),
      gender: asString(profile?.gender),
      height_cm: asNumberString(profile?.height_cm),
      marital_status: asString(profile?.marital_status),
      phone_country_iso: asString(contact?.phone_country_iso),
      phone_number: asString(contact?.phone_number),
      phone_country_code: asString(contact?.phone_country_code),
      phone_e164: asString(contact?.phone_e164),
    },
  };
}

export async function loadLocationDraft(
  supabase: SupabaseClient,
  userId: string,
): Promise<DraftLoadResult<LocationFormValues>> {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "country_code,state_province,city,is_of_indian_origin,indian_state_or_region,indian_city_or_region_of_origin",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logReadError("profiles", error.code);
    return { ok: false };
  }

  return {
    ok: true,
    values: {
      ...EMPTY_LOCATION_FORM,
      country_code: asString(data?.country_code),
      state_province: asString(data?.state_province),
      city: asString(data?.city),
      is_of_indian_origin:
        typeof data?.is_of_indian_origin === "boolean"
          ? String(data.is_of_indian_origin)
          : "",
      indian_state_or_region: asString(data?.indian_state_or_region),
      indian_city_or_region_of_origin: asString(
        data?.indian_city_or_region_of_origin,
      ),
    },
  };
}

export async function loadFaithDraft(
  supabase: SupabaseClient,
  userId: string,
): Promise<DraftLoadResult<FaithFormValues>> {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "christian_faith_confirmed,denomination_code,denomination_other,baptized,faith_importance,faith_journey",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logReadError("profiles", error.code);
    return { ok: false };
  }

  return {
    ok: true,
    values: {
      ...EMPTY_FAITH_FORM,
      christian_faith_confirmed: asBooleanString(
        data?.christian_faith_confirmed,
      ),
      denomination_code: asString(data?.denomination_code),
      denomination_other: asString(data?.denomination_other),
      baptized: asBooleanString(data?.baptized),
      faith_importance: asString(data?.faith_importance),
      faith_journey: asString(data?.faith_journey),
    },
  };
}

export async function loadChurchDraft(
  supabase: SupabaseClient,
  userId: string,
): Promise<DraftLoadResult<ChurchFormValues>> {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "church_attendance_status,church_name,church_country_code,church_state_province,church_city,years_at_church,attendance_frequency,ministry_involvement,ministry_description",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logReadError("profiles", error.code);
    return { ok: false };
  }

  return {
    ok: true,
    values: {
      ...EMPTY_CHURCH_FORM,
      church_attendance_status: asString(data?.church_attendance_status),
      church_name: asString(data?.church_name),
      church_country_code: asString(data?.church_country_code),
      church_state_province: asString(data?.church_state_province),
      church_city: asString(data?.church_city),
      years_at_church: asNumberString(data?.years_at_church),
      attendance_frequency: asString(data?.attendance_frequency),
      ministry_involvement: asBooleanString(data?.ministry_involvement),
      ministry_description: asString(data?.ministry_description),
    },
  };
}

export async function loadEducationDraft(
  supabase: SupabaseClient,
  userId: string,
): Promise<DraftLoadResult<EducationFormValues>> {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "education_level,education_details,field_of_study,occupation_category,occupation_title,employment_status,mother_tongue_code,languages",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logReadError("profiles", error.code);
    return { ok: false };
  }

  const motherTongueCode = asString(data?.mother_tongue_code);

  return {
    ok: true,
    values: {
      ...EMPTY_EDUCATION_FORM,
      education_level: asString(data?.education_level),
      education_details: asString(data?.education_details),
      field_of_study: asString(data?.field_of_study),
      occupation_category: asString(data?.occupation_category),
      occupation_title: asString(data?.occupation_title),
      employment_status: asString(data?.employment_status),
      mother_tongue_code: motherTongueCode,
      languages: asStringArray(data?.languages).filter(
        (language) => language !== motherTongueCode,
      ),
    },
  };
}

export async function loadFamilyDraft(
  supabase: SupabaseClient,
  userId: string,
): Promise<DraftLoadResult<FamilyFormValues>> {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "about_me,christian_family_background,parents_christian,number_of_siblings,family_location,family_description,family_values,willing_to_relocate,smoking,alcohol_use,has_children,number_of_children,children_living_with_member",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logReadError("profiles", error.code);
    return { ok: false };
  }

  return {
    ok: true,
    values: {
      ...EMPTY_FAMILY_FORM,
      about_me: asString(data?.about_me),
      christian_family_background: asString(
        data?.christian_family_background,
      ),
      parents_christian: asBooleanString(data?.parents_christian),
      number_of_siblings: asNumberString(data?.number_of_siblings),
      family_location: asString(data?.family_location),
      family_description: asString(data?.family_description),
      family_values: asString(data?.family_values),
      willing_to_relocate: asString(data?.willing_to_relocate),
      smoking: asString(data?.smoking),
      alcohol_use: asString(data?.alcohol_use),
      has_children: asBooleanString(data?.has_children),
      number_of_children: asNumberString(data?.number_of_children),
      children_living_with_member: asString(
        data?.children_living_with_member,
      ),
    },
  };
}

export async function loadPreferencesDraft(
  supabase: SupabaseClient,
  userId: string,
): Promise<DraftLoadResult<PreferencesFormValues>> {
  const { data, error } = await supabase
    .from("partner_preferences")
    .select(
      "minimum_age,maximum_age,preferred_country_codes,preferred_states_provinces,preferred_denomination_codes,baptized_partner_requirement,preferred_marital_statuses,preferred_education_levels,preferred_language_codes,relocation_expectation,faith_expectations,other_preferences",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logReadError("partner_preferences", error.code);
    return { ok: false };
  }

  return {
    ok: true,
    values: {
      ...EMPTY_PREFERENCES_FORM,
      minimum_age: asNumberString(data?.minimum_age),
      maximum_age: asNumberString(data?.maximum_age),
      preferred_country_codes: asStringArray(data?.preferred_country_codes),
      preferred_states_provinces: asStringArray(
        data?.preferred_states_provinces,
      ),
      preferred_denomination_codes: asStringArray(
        data?.preferred_denomination_codes,
      ),
      baptized_partner_requirement: asString(
        data?.baptized_partner_requirement,
      ),
      preferred_marital_statuses: asStringArray(
        data?.preferred_marital_statuses,
      ),
      preferred_education_levels: asStringArray(
        data?.preferred_education_levels,
      ),
      preferred_language_codes: asStringArray(data?.preferred_language_codes),
      relocation_expectation: asString(data?.relocation_expectation),
      faith_expectations: asString(data?.faith_expectations),
      other_preferences: asString(data?.other_preferences),
    },
  };
}

export async function getResumeDestination(
  supabase: SupabaseClient,
  userId: string,
): Promise<DraftLoadResult<OnboardingResumeRoute>> {
  const [
    basicResult,
    locationResult,
    faithResult,
    churchResult,
    educationResult,
    familyResult,
    preferencesResult,
  ] = await Promise.all([
    loadBasicDraft(supabase, userId),
    loadLocationDraft(supabase, userId),
    loadFaithDraft(supabase, userId),
    loadChurchDraft(supabase, userId),
    loadEducationDraft(supabase, userId),
    loadFamilyDraft(supabase, userId),
    loadPreferencesDraft(supabase, userId),
  ]);

  if (
    !basicResult.ok ||
    !locationResult.ok ||
    !faithResult.ok ||
    !churchResult.ok ||
    !educationResult.ok ||
    !familyResult.ok ||
    !preferencesResult.ok
  ) {
    return { ok: false };
  }

  const basic = basicResult.values;
  const age = calculateAge(basic.date_of_birth);
  const basicComplete = Boolean(
    basic.legal_first_name.trim() &&
      basic.legal_last_name.trim() &&
      basic.display_first_name.trim() &&
      age !== null &&
      age >= 18 &&
      basic.gender &&
      basic.height_cm &&
      basic.marital_status &&
      basic.phone_country_iso &&
      basic.phone_country_code &&
      basic.phone_number &&
      basic.phone_e164,
  );

  if (!basicComplete) {
    return { ok: true, values: "/onboarding/basic" };
  }

  const location = locationResult.values;
  const locationComplete = Boolean(
    location.country_code.trim() &&
      location.state_province.trim() &&
      location.city.trim() &&
      location.is_of_indian_origin !== "",
  );

  if (!locationComplete) {
    return { ok: true, values: "/onboarding/location" };
  }

  const faith = faithResult.values;
  const faithComplete = Boolean(
    faith.christian_faith_confirmed === "true" &&
      faith.denomination_code &&
      (faith.denomination_code !== "other" ||
        faith.denomination_other.trim()) &&
      faith.baptized !== "" &&
      faith.faith_importance &&
      faith.faith_journey.trim(),
  );

  if (!faithComplete) {
    return { ok: true, values: "/onboarding/faith" };
  }

  const church = churchResult.values;
  const churchComplete = Boolean(
    church.church_attendance_status &&
      (church.church_attendance_status !== "yes" ||
        (church.church_name.trim() &&
          church.church_country_code &&
          church.church_city.trim() &&
          church.attendance_frequency &&
          church.ministry_involvement !== "" &&
          (church.ministry_involvement !== "true" ||
            church.ministry_description.trim()))),
  );

  if (!churchComplete) {
    return { ok: true, values: "/onboarding/church" };
  }

  const education = educationResult.values;
  const educationComplete = Boolean(
    education.education_level &&
      education.occupation_category &&
      education.occupation_title.trim() &&
      education.employment_status &&
      education.mother_tongue_code,
  );

  if (!educationComplete) {
    return { ok: true, values: "/onboarding/education" };
  }

  const family = familyResult.values;
  if (
    !family.about_me.trim() ||
    !family.willing_to_relocate ||
    !family.smoking ||
    !family.alcohol_use ||
    family.has_children === "" ||
    (family.has_children === "true" &&
      (!family.number_of_children.trim() ||
        !family.children_living_with_member))
  ) {
    return { ok: true, values: "/onboarding/family" };
  }

  const preferences = preferencesResult.values;
  const minimumAge = Number(preferences.minimum_age);
  const maximumAge = Number(preferences.maximum_age);
  const ageRangeComplete =
    preferences.minimum_age.trim() !== "" &&
    preferences.maximum_age.trim() !== "" &&
    Number.isInteger(minimumAge) &&
    Number.isInteger(maximumAge) &&
    minimumAge >= 18 &&
    minimumAge <= 100 &&
    maximumAge >= 18 &&
    maximumAge <= 100 &&
    maximumAge >= minimumAge;
  const preferencesComplete = Boolean(
    preferences.faith_expectations.trim() && ageRangeComplete,
  );

  if (!preferencesComplete) {
    return { ok: true, values: "/onboarding/preferences" };
  }

  return { ok: true, values: "/onboarding/review" };
}

function logWriteError(table: EditableTable, code: string) {
  console.error("Unable to save onboarding draft.", { table, code });
}

async function updateOwnRow(
  supabase: SupabaseClient,
  table: EditableTable,
  userId: string,
  fields: StepFields,
) {
  const { data, error } = await supabase
    .from(table)
    .update(fields)
    .eq("user_id", userId)
    .select("user_id")
    .maybeSingle();

  if (error) {
    logWriteError(table, error.code);
    return { ok: false as const };
  }

  return { ok: true as const, updated: data !== null };
}

export async function saveOwnStepFields(
  supabase: SupabaseClient,
  table: EditableTable,
  userId: string,
  fields: StepFields,
) {
  const updateResult = await updateOwnRow(supabase, table, userId, fields);
  if (!updateResult.ok) {
    return false;
  }
  if (updateResult.updated) {
    return true;
  }

  const { error: insertError } = await supabase.from(table).insert(fields);
  if (!insertError) {
    return true;
  }

  if (insertError.code !== "23505") {
    logWriteError(table, insertError.code);
    return false;
  }

  const retryResult = await updateOwnRow(supabase, table, userId, fields);
  if (!retryResult.ok || !retryResult.updated) {
    if (retryResult.ok) {
      console.error("Unable to recover onboarding insert race.", { table });
    }
    return false;
  }

  return true;
}
