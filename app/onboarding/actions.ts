"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getOnboardingAccess } from "@/lib/onboarding/auth";
import { saveOwnStepFields } from "@/lib/onboarding/data";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  normalizeInternationalPhone,
  type NormalizedPhone,
} from "@/lib/phone/normalization";
import {
  validateBasicForm,
  validateChurchForm,
  validateEducationForm,
  validateFaithForm,
  validateFamilyForm,
  validateLocationForm,
  validatePreferencesForm,
  type BasicFormValues,
  type ChurchFormValues,
  type EducationFormValues,
  type FamilyFormValues,
  type FaithFormValues,
  type LocationFormValues,
  type OnboardingActionState,
  type PreferencesFormValues,
} from "@/lib/onboarding/validation";

const SAVE_FAILURE_MESSAGE =
  "We couldn't save all of these details. Some changes may already be saved; reload the page to confirm, then try again.";
const EMAIL_CONFIRMATION_MESSAGE =
  "Confirm your email address before creating or editing your profile draft.";

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function getStringValues(formData: FormData, name: string) {
  return formData
    .getAll(name)
    .map((value) => (typeof value === "string" ? value : ""));
}

function accessFailure(
  status: "unavailable" | "unauthenticated" | "email-unconfirmed",
): OnboardingActionState {
  if (status === "email-unconfirmed") {
    return { status: "error", message: EMAIL_CONFIRMATION_MESSAGE };
  }
  if (status === "unauthenticated") {
    return {
      status: "error",
      message: "Your session has ended. Sign in again to continue.",
    };
  }
  return {
    status: "error",
    message: "We couldn't verify your sign-in. Please refresh and try again.",
  };
}

function getBasicFormValues(formData: FormData): BasicFormValues {
  return {
    legal_first_name: getString(formData, "legal_first_name"),
    legal_middle_name: getString(formData, "legal_middle_name"),
    legal_last_name: getString(formData, "legal_last_name"),
    display_first_name: getString(formData, "display_first_name"),
    date_of_birth: getString(formData, "date_of_birth"),
    gender: getString(formData, "gender"),
    height_cm: getString(formData, "height_cm"),
    marital_status: getString(formData, "marital_status"),
    phone_country_iso: getString(formData, "phone_country_iso"),
    phone_number: getString(formData, "phone_number"),
  };
}

function getLocationFormValues(formData: FormData): LocationFormValues {
  return {
    country_code: getString(formData, "country_code"),
    state_province: getString(formData, "state_province"),
    city: getString(formData, "city"),
    is_of_indian_origin: getString(formData, "is_of_indian_origin"),
    indian_state_or_region: getString(formData, "indian_state_or_region"),
    indian_city_or_region_of_origin: getString(
      formData,
      "indian_city_or_region_of_origin",
    ),
  };
}

function getFaithFormValues(formData: FormData): FaithFormValues {
  return {
    christian_faith_confirmed: getString(
      formData,
      "christian_faith_confirmed",
    ),
    denomination_code: getString(formData, "denomination_code"),
    denomination_other: getString(formData, "denomination_other"),
    baptized: getString(formData, "baptized"),
    faith_importance: getString(formData, "faith_importance"),
    faith_journey: getString(formData, "faith_journey"),
  };
}

function getChurchFormValues(formData: FormData): ChurchFormValues {
  return {
    church_attendance_status: getString(
      formData,
      "church_attendance_status",
    ),
    church_name: getString(formData, "church_name"),
    church_country_code: getString(formData, "church_country_code"),
    church_state_province: getString(formData, "church_state_province"),
    church_city: getString(formData, "church_city"),
    years_at_church: getString(formData, "years_at_church"),
    attendance_frequency: getString(formData, "attendance_frequency"),
    ministry_involvement: getString(formData, "ministry_involvement"),
    ministry_description: getString(formData, "ministry_description"),
  };
}

function getEducationFormValues(formData: FormData): EducationFormValues {
  return {
    education_level: getString(formData, "education_level"),
    education_details: getString(formData, "education_details"),
    field_of_study: getString(formData, "field_of_study"),
    occupation_category: getString(formData, "occupation_category"),
    occupation_title: getString(formData, "occupation_title"),
    employment_status: getString(formData, "employment_status"),
    mother_tongue_code: getString(formData, "mother_tongue_code"),
    languages: getStringValues(formData, "languages"),
  };
}

function getFamilyFormValues(formData: FormData): FamilyFormValues {
  return {
    about_me: getString(formData, "about_me"),
    christian_family_background: getString(
      formData,
      "christian_family_background",
    ),
    parents_christian: getString(formData, "parents_christian"),
    number_of_siblings: getString(formData, "number_of_siblings"),
    family_location: getString(formData, "family_location"),
    family_description: getString(formData, "family_description"),
    family_values: getString(formData, "family_values"),
    willing_to_relocate: getString(formData, "willing_to_relocate"),
    smoking: getString(formData, "smoking"),
    alcohol_use: getString(formData, "alcohol_use"),
    has_children: getString(formData, "has_children"),
    number_of_children: getString(formData, "number_of_children"),
    children_living_with_member: getString(
      formData,
      "children_living_with_member",
    ),
  };
}

function getPreferencesFormValues(formData: FormData): PreferencesFormValues {
  return {
    minimum_age: getString(formData, "minimum_age"),
    maximum_age: getString(formData, "maximum_age"),
    preferred_country_codes: getStringValues(
      formData,
      "preferred_country_codes",
    ),
    preferred_states_provinces: getStringValues(
      formData,
      "preferred_states_provinces",
    ),
    preferred_denomination_codes: getStringValues(
      formData,
      "preferred_denomination_codes",
    ),
    baptized_partner_requirement: getString(
      formData,
      "baptized_partner_requirement",
    ),
    preferred_marital_statuses: getStringValues(
      formData,
      "preferred_marital_statuses",
    ),
    preferred_education_levels: getStringValues(
      formData,
      "preferred_education_levels",
    ),
    preferred_language_codes: getStringValues(
      formData,
      "preferred_language_codes",
    ),
    relocation_expectation: getString(
      formData,
      "relocation_expectation",
    ),
    faith_expectations: getString(formData, "faith_expectations"),
    other_preferences: getString(formData, "other_preferences"),
  };
}

function refreshOnboardingPages() {
  revalidatePath("/onboarding");
  revalidatePath("/onboarding/basic");
  revalidatePath("/onboarding/location");
  revalidatePath("/onboarding/faith");
  revalidatePath("/onboarding/church");
  revalidatePath("/onboarding/education");
  revalidatePath("/onboarding/family");
  revalidatePath("/onboarding/preferences");
  revalidatePath("/account");
  revalidatePath("/account/preferences");
}

export async function saveBasicAction(
  previousState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  void previousState;

  const access = await getOnboardingAccess();
  if (access.status !== "authenticated") {
    return accessFailure(access.status);
  }

  const validation = validateBasicForm(getBasicFormValues(formData));
  if (!validation.ok) {
    return {
      status: "error",
      message: "Review the highlighted fields and try again.",
      fieldErrors: validation.errors,
    };
  }

  const phoneForm = getBasicFormValues(formData);
  const phoneAction = getString(formData, "phone_action");
  if (phoneAction && phoneAction !== "remove") {
    return {
      status: "error",
      message: "Review the mobile contact details and try again.",
    };
  }

  const { data: existingContact, error: contactReadError } = await access.supabase
    .from("private_contacts")
    .select(
      "phone_country_iso,phone_country_code,phone_number,phone_e164",
    )
    .eq("user_id", access.userId)
    .maybeSingle();
  if (contactReadError) {
    console.error("Unable to read current phone contact.", {
      errorCode: contactReadError.code,
    });
    return { status: "error", message: SAVE_FAILURE_MESSAGE };
  }

  let phoneOperation:
    | { operation: "set"; value: NormalizedPhone }
    | { operation: "clear" }
    | null = null;
  const requestedCountry = phoneForm.phone_country_iso.trim().toUpperCase();
  const requestedNumber = phoneForm.phone_number.replace(/[\s()-]/g, "").trim();
  const currentNumber = existingContact?.phone_number ?? null;

  if (phoneAction === "remove") {
    if (requestedCountry || requestedNumber) {
      return {
        status: "error",
        message: "Clear the mobile fields before removing the number.",
      };
    }
    phoneOperation = { operation: "clear" };
  } else if (requestedCountry && requestedNumber) {
    const normalizedPhone = normalizeInternationalPhone(
      requestedCountry,
      phoneForm.phone_number,
    );
    if (!normalizedPhone.ok) {
      return {
        status: "error",
        message: "Review the highlighted phone fields and try again.",
        fieldErrors: normalizedPhone.errors,
      };
    }

    const currentPhoneIsSame =
      existingContact?.phone_country_iso === normalizedPhone.value.phone_country_iso &&
      existingContact?.phone_country_code === normalizedPhone.value.phone_country_code &&
      existingContact?.phone_number === normalizedPhone.value.phone_number &&
      existingContact?.phone_e164 === normalizedPhone.value.phone_e164;
    if (!currentPhoneIsSame) {
      phoneOperation = { operation: "set", value: normalizedPhone.value };
    }
  } else if (requestedNumber && !requestedCountry) {
    const unchangedLegacyPhone =
      existingContact?.phone_country_iso === null &&
      currentNumber !== null &&
      requestedNumber === currentNumber;
    if (!unchangedLegacyPhone) {
      return {
        status: "error",
        message: "Choose a mobile country before changing the number.",
        fieldErrors: {
          phone_country_iso: "Choose a mobile country.",
        },
      };
    }
  }

  const admin = phoneOperation ? createAdminClient() : null;
  if (admin && !admin.ok) {
    console.error("Trusted phone update is not configured.");
    return {
      status: "error",
      message: "We couldn't securely save your mobile number. Please try again later.",
    };
  }

  const profileSaved = await saveOwnStepFields(
    access.supabase,
    "profiles",
    access.userId,
    validation.value.profile,
  );
  if (!profileSaved) {
    return { status: "error", message: SAVE_FAILURE_MESSAGE };
  }

  const contactSaved = await saveOwnStepFields(
    access.supabase,
    "private_contacts",
    access.userId,
    validation.value.contact,
  );
  if (!contactSaved) {
    return { status: "error", message: SAVE_FAILURE_MESSAGE };
  }

  if (phoneOperation && admin?.ok) {
    const phoneValues =
      phoneOperation.operation === "set" ? phoneOperation.value : null;
    const phoneResult = await admin.client.rpc(
      "update_member_phone",
      {
        p_user_id: access.userId,
        p_operation: phoneOperation.operation,
        p_country_iso: phoneValues?.phone_country_iso ?? null,
        p_country_code: phoneValues?.phone_country_code ?? null,
        p_phone_number: phoneValues?.phone_number ?? null,
        p_phone_e164: phoneValues?.phone_e164 ?? null,
      },
    );
    const phoneError = phoneResult.error;
    if (phoneError) {
      const errorCode =
        typeof phoneError.code === "string" &&
        /^(?:[0-9]{5}|PGRST[0-9]{3})$/.test(phoneError.code)
          ? phoneError.code
          : null;
      const failureStage = "phone_rpc";
      const errorCategory = errorCode
        ? errorCode.startsWith("PGRST")
          ? "postgrest"
          : "database"
        : phoneResult.status === 401 || phoneResult.status === 403
          ? "authorization"
          : phoneResult.status >= 400
            ? "http"
            : "unknown";

      console.error("Unable to save trusted phone update.", {
        failureStage,
        status: phoneResult.status,
        errorCode,
        errorCategory,
      });
      return { status: "error", message: SAVE_FAILURE_MESSAGE };
    }
  }

  refreshOnboardingPages();

  const intent = getString(formData, "intent");
  if (intent === "exit") {
    redirect("/account");
  }
  if (intent === "continue") {
    redirect("/onboarding/location");
  }

  return { status: "success", message: "Your basic information is saved." };
}

export async function saveLocationAction(
  previousState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  void previousState;

  const access = await getOnboardingAccess();
  if (access.status !== "authenticated") {
    return accessFailure(access.status);
  }

  const intent = getString(formData, "intent");
  const validation = validateLocationForm(
    getLocationFormValues(formData),
    { requireSubmissionFields: intent !== "exit" },
  );
  if (!validation.ok) {
    return {
      status: "error",
      message: "Review the highlighted fields and try again.",
      fieldErrors: validation.errors,
    };
  }

  const saved = await saveOwnStepFields(
    access.supabase,
    "profiles",
    access.userId,
    validation.value,
  );
  if (!saved) {
    return { status: "error", message: SAVE_FAILURE_MESSAGE };
  }

  refreshOnboardingPages();

  if (intent === "exit") {
    redirect("/account");
  }
  if (intent === "continue") {
    redirect("/onboarding/faith");
  }

  return {
    status: "success",
    message: "Your location details are saved.",
  };
}

export async function saveFaithAction(
  previousState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  void previousState;

  const access = await getOnboardingAccess();
  if (access.status !== "authenticated") {
    return accessFailure(access.status);
  }

  const validation = validateFaithForm(getFaithFormValues(formData));
  if (!validation.ok) {
    return {
      status: "error",
      message: "Review the highlighted fields and try again.",
      fieldErrors: validation.errors,
    };
  }

  const saved = await saveOwnStepFields(
    access.supabase,
    "profiles",
    access.userId,
    validation.value,
  );
  if (!saved) {
    return { status: "error", message: SAVE_FAILURE_MESSAGE };
  }

  refreshOnboardingPages();

  const intent = getString(formData, "intent");
  if (intent === "exit") {
    redirect("/account");
  }
  if (intent === "continue") {
    redirect("/onboarding/church");
  }

  return {
    status: "success",
    message: "Your Christian faith information is saved.",
  };
}

export async function saveChurchAction(
  previousState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  void previousState;

  const access = await getOnboardingAccess();
  if (access.status !== "authenticated") {
    return accessFailure(access.status);
  }

  const validation = validateChurchForm(getChurchFormValues(formData));
  if (!validation.ok) {
    return {
      status: "error",
      message: "Review the highlighted fields and try again.",
      fieldErrors: validation.errors,
    };
  }

  const saved = await saveOwnStepFields(
    access.supabase,
    "profiles",
    access.userId,
    validation.value,
  );
  if (!saved) {
    return { status: "error", message: SAVE_FAILURE_MESSAGE };
  }

  refreshOnboardingPages();

  const intent = getString(formData, "intent");
  if (intent === "exit") {
    redirect("/account");
  }
  if (intent === "continue") {
    redirect("/onboarding/education");
  }

  return {
    status: "success",
    message: "Your church information is saved.",
  };
}

export async function saveEducationAction(
  previousState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  void previousState;

  const access = await getOnboardingAccess();
  if (access.status !== "authenticated") {
    return accessFailure(access.status);
  }

  const validation = validateEducationForm(getEducationFormValues(formData));
  if (!validation.ok) {
    return {
      status: "error",
      message: "Review the highlighted fields and try again.",
      fieldErrors: validation.errors,
    };
  }

  const saved = await saveOwnStepFields(
    access.supabase,
    "profiles",
    access.userId,
    validation.value,
  );
  if (!saved) {
    return { status: "error", message: SAVE_FAILURE_MESSAGE };
  }

  refreshOnboardingPages();

  const intent = getString(formData, "intent");
  if (intent === "exit") {
    redirect("/account");
  }
  if (intent === "continue") {
    redirect("/onboarding/family");
  }

  return {
    status: "success",
    message: "Education and career information saved.",
    savedEducationValues: {
      education_level: validation.value.education_level ?? "",
      education_details: validation.value.education_details ?? "",
      field_of_study: validation.value.field_of_study ?? "",
      occupation_category: validation.value.occupation_category ?? "",
      occupation_title: validation.value.occupation_title ?? "",
      employment_status: validation.value.employment_status ?? "",
      mother_tongue_code: validation.value.mother_tongue_code ?? "",
      languages: validation.value.languages,
    },
  };
}

export async function saveFamilyAction(
  previousState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  void previousState;

  const access = await getOnboardingAccess();
  if (access.status !== "authenticated") {
    return accessFailure(access.status);
  }

  const validation = validateFamilyForm(getFamilyFormValues(formData));
  if (!validation.ok) {
    return {
      status: "error",
      message: "Review the highlighted fields and try again.",
      fieldErrors: validation.errors,
    };
  }

  const saved = await saveOwnStepFields(
    access.supabase,
    "profiles",
    access.userId,
    validation.value,
  );
  if (!saved) {
    return { status: "error", message: SAVE_FAILURE_MESSAGE };
  }

  refreshOnboardingPages();

  const intent = getString(formData, "intent");
  if (intent === "exit") {
    redirect("/account");
  }
  if (intent === "continue") {
    redirect("/onboarding/preferences");
  }

  const value = validation.value;
  return {
    status: "success",
    message: "Family and lifestyle information saved.",
    savedFamilyValues: {
      about_me: value.about_me ?? "",
      christian_family_background: value.christian_family_background ?? "",
      parents_christian:
        value.parents_christian === null ? "" : String(value.parents_christian),
      number_of_siblings:
        value.number_of_siblings === null
          ? ""
          : String(value.number_of_siblings),
      family_location: value.family_location ?? "",
      family_description: value.family_description ?? "",
      family_values: value.family_values ?? "",
      willing_to_relocate: value.willing_to_relocate ?? "",
      smoking: value.smoking ?? "",
      alcohol_use: value.alcohol_use ?? "",
      has_children:
        value.has_children === null ? "" : String(value.has_children),
      number_of_children:
        value.number_of_children === null
          ? ""
          : String(value.number_of_children),
      children_living_with_member: value.children_living_with_member ?? "",
    },
  };
}

export async function savePreferencesAction(
  previousState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  void previousState;

  const access = await getOnboardingAccess();
  if (access.status !== "authenticated") {
    return accessFailure(access.status);
  }

  const intent = getString(formData, "intent");
  const validation = validatePreferencesForm(
    getPreferencesFormValues(formData),
    { requireSubmissionFields: intent !== "exit" },
  );
  if (!validation.ok) {
    return {
      status: "error",
      message: "Review the highlighted fields and try again.",
      fieldErrors: validation.errors,
    };
  }

  const value = validation.value;
  const { data: saved, error } = await access.supabase.rpc(
    "update_own_partner_preferences",
    {
      p_minimum_age: value.minimum_age,
      p_maximum_age: value.maximum_age,
      p_preferred_country_codes: value.preferred_country_codes,
      p_preferred_states_provinces: value.preferred_states_provinces,
      p_preferred_denomination_codes: value.preferred_denomination_codes,
      p_baptized_partner_requirement: value.baptized_partner_requirement,
      p_preferred_marital_statuses: value.preferred_marital_statuses,
      p_preferred_education_levels: value.preferred_education_levels,
      p_preferred_language_codes: value.preferred_language_codes,
      p_relocation_expectation: value.relocation_expectation,
      p_faith_expectations: value.faith_expectations,
      p_other_preferences: value.other_preferences,
    },
  );
  if (error || saved !== true) {
    if (error) {
      console.error("Unable to save partner preferences.", {
        code: error.code,
      });
    } else {
      console.error("Partner preferences RPC returned an invalid result.");
    }
    return { status: "error", message: SAVE_FAILURE_MESSAGE };
  }

  refreshOnboardingPages();

  if (intent === "exit") {
    redirect("/account");
  }
  if (intent === "continue") {
    redirect("/onboarding/review");
  }

  return {
    status: "success",
    message: "Partner preferences saved.",
    savedPreferencesValues: {
      minimum_age: value.minimum_age === null ? "" : String(value.minimum_age),
      maximum_age: value.maximum_age === null ? "" : String(value.maximum_age),
      preferred_country_codes: value.preferred_country_codes,
      preferred_states_provinces: value.preferred_states_provinces,
      preferred_denomination_codes: value.preferred_denomination_codes,
      baptized_partner_requirement: value.baptized_partner_requirement ?? "",
      preferred_marital_statuses: value.preferred_marital_statuses ?? [],
      preferred_education_levels: value.preferred_education_levels,
      preferred_language_codes: value.preferred_language_codes,
      relocation_expectation: value.relocation_expectation ?? "",
      faith_expectations: value.faith_expectations ?? "",
      other_preferences: value.other_preferences ?? "",
    },
  };
}
