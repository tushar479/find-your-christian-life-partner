"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getOnboardingAccess } from "@/lib/onboarding/auth";
import { saveOwnStepFields } from "@/lib/onboarding/data";
import {
  validateBasicForm,
  validateChurchForm,
  validateEducationForm,
  validateFaithForm,
  validateLocationForm,
  type BasicFormValues,
  type ChurchFormValues,
  type EducationFormValues,
  type FaithFormValues,
  type LocationFormValues,
  type OnboardingActionState,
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
    phone_country_code: getString(formData, "phone_country_code"),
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

function refreshOnboardingPages() {
  revalidatePath("/onboarding");
  revalidatePath("/onboarding/basic");
  revalidatePath("/onboarding/location");
  revalidatePath("/onboarding/faith");
  revalidatePath("/onboarding/church");
  revalidatePath("/onboarding/education");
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

  const validation = validateLocationForm(getLocationFormValues(formData));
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

  return {
    status: "success",
    message:
      intent === "continue"
        ? "Education and career information saved.\nThe next profile section will be available in the next development phase."
        : "Education and career information saved.",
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
