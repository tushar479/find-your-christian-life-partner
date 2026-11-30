"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getOnboardingAccess } from "@/lib/onboarding/auth";
import { saveOwnStepFields } from "@/lib/onboarding/data";
import {
  validateBasicForm,
  validateLocationForm,
  type BasicFormValues,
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

function refreshOnboardingPages() {
  revalidatePath("/onboarding");
  revalidatePath("/onboarding/basic");
  revalidatePath("/onboarding/location");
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

  return {
    status: "success",
    message:
      intent === "continue"
        ? "Your location details are saved. The next section will be available in a later onboarding phase."
        : "Your location details are saved.",
  };
}
