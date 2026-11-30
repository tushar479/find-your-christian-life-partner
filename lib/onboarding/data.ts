import "server-only";

import type { createClient } from "@/lib/supabase/server";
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

function asString(value: unknown) {
  return typeof value === "string" ? value : "";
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

function logReadError(table: EditableTable, code: string) {
  console.error("Unable to load onboarding draft.", { table, code });
}

export async function loadBasicDraft(
  supabase: SupabaseClient,
  userId: string,
): Promise<DraftLoadResult<BasicFormValues>> {
  const [profileResult, contactResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_first_name,date_of_birth,gender,height_cm,marital_status")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("private_contacts")
      .select(
        "legal_first_name,legal_middle_name,legal_last_name,phone_country_code,phone_number",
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
      phone_country_code: asString(contact?.phone_country_code),
      phone_number: asString(contact?.phone_number),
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
): Promise<DraftLoadResult<string>> {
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
  const basicComplete = Boolean(
    basic.legal_first_name.trim() &&
      basic.legal_last_name.trim() &&
      basic.display_first_name.trim() &&
      basic.date_of_birth &&
      basic.gender &&
      basic.height_cm &&
      basic.marital_status &&
      basic.phone_country_code &&
      basic.phone_number,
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
    faith.christian_faith_confirmed !== "" &&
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
      education.mother_tongue_code,
  );

  if (!educationComplete) {
    return { ok: true, values: "/onboarding/education" };
  }

  const family = familyResult.values;
  if (!family.about_me.trim()) {
    return { ok: true, values: "/onboarding/family" };
  }

  const preferences = preferencesResult.values;
  const hasMinimumAge = Boolean(preferences.minimum_age.trim());
  const hasMaximumAge = Boolean(preferences.maximum_age.trim());
  const ageRangeComplete =
    (!hasMinimumAge && !hasMaximumAge) ||
    (hasMinimumAge &&
      hasMaximumAge &&
      Number(preferences.minimum_age) >= 18 &&
      Number(preferences.minimum_age) <= 100 &&
      Number(preferences.maximum_age) >= 18 &&
      Number(preferences.maximum_age) <= 100 &&
      Number(preferences.maximum_age) >= Number(preferences.minimum_age));
  const preferencesComplete = Boolean(
    preferences.faith_expectations.trim() && ageRangeComplete,
  );

  if (!preferencesComplete) {
    return { ok: true, values: "/onboarding/preferences" };
  }

  return { ok: true, values: "/onboarding/preferences" };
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
