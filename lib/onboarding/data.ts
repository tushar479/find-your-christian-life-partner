import "server-only";

import type { createClient } from "@/lib/supabase/server";
import {
  EMPTY_BASIC_FORM,
  EMPTY_LOCATION_FORM,
  type BasicContactFields,
  type BasicProfileFields,
  type BasicFormValues,
  type LocationProfileFields,
  type LocationFormValues,
} from "@/lib/onboarding/validation";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
type StepFields = Partial<
  BasicProfileFields & BasicContactFields & LocationProfileFields
>;
type EditableTable = "profiles" | "private_contacts";

export type DraftLoadResult<T> =
  | { ok: true; values: T }
  | { ok: false };

function asString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function asNumberString(value: unknown) {
  return typeof value === "number" ? String(value) : "";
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

export async function getResumeDestination(
  supabase: SupabaseClient,
  userId: string,
): Promise<DraftLoadResult<string>> {
  const [basicResult, locationResult] = await Promise.all([
    loadBasicDraft(supabase, userId),
    loadLocationDraft(supabase, userId),
  ]);

  if (!basicResult.ok || !locationResult.ok) {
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

  return { ok: true, values: "/onboarding/location" };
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
