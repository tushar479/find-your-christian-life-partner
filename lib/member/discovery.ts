import "server-only";

import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type DiscoveryProfile = {
  profileId: string;
  displayFirstName: string;
  age: number;
  gender: "male" | "female";
  countryCode: string;
  stateProvince: string | null;
  city: string | null;
  educationLevel: string | null;
  occupationCategory: string | null;
  denominationCode: string | null;
  baptized: boolean | null;
  primaryPhotoId: string | null;
};

export type DiscoveryProfileDetail = Omit<
  DiscoveryProfile,
  "primaryPhotoId"
> & {
  heightCm: number | null;
  maritalStatus: string | null;
  faithImportance: string | null;
  fieldOfStudy: string | null;
  occupationTitle: string | null;
  motherTongueCode: string | null;
  languages: string[];
  willingToRelocate: string | null;
  approvedPhotoIds: string[];
};

export type DiscoveryFilters = {
  page: number;
  minimumAge: number | null;
  maximumAge: number | null;
  countryCode: string | null;
  stateProvince: string | null;
  city: string | null;
  educationLevel: string | null;
  denominationCode: string | null;
  baptized: boolean | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isAge(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 18 && Number(value) <= 100;
}

function isGender(value: unknown): value is "male" | "female" {
  return value === "male" || value === "female";
}

function isUuidOrNull(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && UUID_PATTERN.test(value));
}

function isValidHeight(value: unknown): value is number | null {
  return (
    value === null ||
    (typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 100 &&
      value <= 250)
  );
}

export function parseDiscoveryProfiles(
  data: unknown,
): DiscoveryProfile[] | null {
  if (!Array.isArray(data)) {
    return null;
  }

  const profiles: DiscoveryProfile[] = [];
  for (const row of data) {
    if (
      !isRecord(row) ||
      typeof row.profile_id !== "string" ||
      !UUID_PATTERN.test(row.profile_id) ||
      typeof row.display_first_name !== "string" ||
      !isAge(row.age) ||
      !isGender(row.gender) ||
      typeof row.country_code !== "string" ||
      !/^[A-Z]{2}$/.test(row.country_code) ||
      !nullableString(row.state_province) ||
      !nullableString(row.city) ||
      !nullableString(row.education_level) ||
      !nullableString(row.occupation_category) ||
      !nullableString(row.denomination_code) ||
      (row.baptized !== null && typeof row.baptized !== "boolean") ||
      !isUuidOrNull(row.primary_photo_id)
    ) {
      return null;
    }

    profiles.push({
      profileId: row.profile_id,
      displayFirstName: row.display_first_name,
      age: row.age,
      gender: row.gender,
      countryCode: row.country_code,
      stateProvince: row.state_province,
      city: row.city,
      educationLevel: row.education_level,
      occupationCategory: row.occupation_category,
      denominationCode: row.denomination_code,
      baptized: row.baptized,
      primaryPhotoId: row.primary_photo_id,
    });
  }

  return profiles;
}

export function parseDiscoveryProfileDetail(
  data: unknown,
): DiscoveryProfileDetail | null | undefined {
  if (!Array.isArray(data)) {
    return undefined;
  }
  if (data.length === 0) {
    return null;
  }

  const row = data[0];
  const heightCm = isRecord(row) ? row.height_cm : undefined;
  if (
    !isRecord(row) ||
    typeof row.profile_id !== "string" ||
    !UUID_PATTERN.test(row.profile_id) ||
    typeof row.display_first_name !== "string" ||
    !isAge(row.age) ||
    !isGender(row.gender) ||
    typeof row.country_code !== "string" ||
    !/^[A-Z]{2}$/.test(row.country_code) ||
    !nullableString(row.state_province) ||
    !nullableString(row.city) ||
    !nullableString(row.education_level) ||
    !nullableString(row.occupation_category) ||
    !nullableString(row.denomination_code) ||
    (row.baptized !== null && typeof row.baptized !== "boolean") ||
    !isValidHeight(heightCm) ||
    !nullableString(row.marital_status) ||
    !nullableString(row.faith_importance) ||
    !nullableString(row.field_of_study) ||
    !nullableString(row.occupation_title) ||
    !nullableString(row.mother_tongue_code) ||
    !Array.isArray(row.languages) ||
    !row.languages.every((language) => typeof language === "string") ||
    !nullableString(row.willing_to_relocate) ||
    !Array.isArray(row.approved_photo_ids) ||
    !row.approved_photo_ids.every(
      (photoId) => typeof photoId === "string" && UUID_PATTERN.test(photoId),
    )
  ) {
    return undefined;
  }

  return {
    profileId: row.profile_id,
    displayFirstName: row.display_first_name,
    age: row.age,
    gender: row.gender,
    countryCode: row.country_code,
    stateProvince: row.state_province,
    city: row.city,
    educationLevel: row.education_level,
    occupationCategory: row.occupation_category,
    denominationCode: row.denomination_code,
    baptized: row.baptized,
    heightCm,
    maritalStatus: row.marital_status,
    faithImportance: row.faith_importance,
    fieldOfStudy: row.field_of_study,
    occupationTitle: row.occupation_title,
    motherTongueCode: row.mother_tongue_code,
    languages: row.languages,
    willingToRelocate: row.willing_to_relocate,
    approvedPhotoIds: row.approved_photo_ids,
  };
}

export async function searchDiscoverableProfiles(
  supabase: SupabaseClient,
  mode: "explore" | "recommended",
  filters: DiscoveryFilters,
): Promise<{ ok: true; profiles: DiscoveryProfile[] } | { ok: false }> {
  const { data, error } = await supabase.rpc("search_discoverable_members", {
    p_search_mode: mode,
    p_page: filters.page,
    p_page_size: 20,
    p_minimum_age: filters.minimumAge,
    p_maximum_age: filters.maximumAge,
    p_country_code: filters.countryCode,
    p_state_province: filters.stateProvince,
    p_city: filters.city,
    p_education_level: filters.educationLevel,
    p_denomination_code: filters.denominationCode,
    p_baptized: filters.baptized,
  });

  if (error) {
    console.error("Member discovery search failed.", { code: error.code });
    return { ok: false };
  }

  const profiles = parseDiscoveryProfiles(data);
  if (!profiles) {
    console.error("Member discovery returned an invalid result.");
    return { ok: false };
  }

  return { ok: true, profiles };
}

export async function loadDiscoverableProfile(
  supabase: SupabaseClient,
  profileId: string,
): Promise<
  | { ok: true; profile: DiscoveryProfileDetail | null }
  | { ok: false }
> {
  const { data, error } = await supabase.rpc(
    "get_discoverable_member_profile",
    { p_profile_id: profileId },
  );
  if (error) {
    console.error("Member discovery profile lookup failed.", {
      code: error.code,
    });
    return { ok: false };
  }

  const profile = parseDiscoveryProfileDetail(data);
  if (profile === undefined) {
    console.error("Member discovery profile lookup returned an invalid result.");
    return { ok: false };
  }

  return { ok: true, profile };
}
