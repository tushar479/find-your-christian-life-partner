"use server";

import { revalidatePath } from "next/cache";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import type {
  ReviewActionHref,
  ReviewActionState,
} from "./review-state";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function failure(
  message: string,
  href?: ReviewActionHref,
): ReviewActionState {
  return href
    ? { status: "error", message, href }
    : { status: "error", message };
}

function logActionFailure(operation: string, errorCode?: string) {
  console.error("Profile review action failed.", {
    operation,
    code:
      errorCode && /^[0-9A-Z]{5}$/.test(errorCode.toUpperCase())
        ? errorCode.toUpperCase()
        : "unknown",
  });
}

function consentErrorMessage(errorMessage: string) {
  switch (errorMessage) {
    case "consent_document_not_current":
      return "This consent document is no longer current. Refresh to see the latest documents.";
    case "email_unconfirmed":
      return "Confirm your email before accepting consent.";
    case "profile_not_editable_for_consent":
    case "account_not_eligible_for_consent":
      return "Consent cannot be changed in the current profile status.";
    default:
      return "We couldn't record your consent. Refresh the page and try again.";
  }
}

function submissionErrorDetails(errorMessage: string): {
  message: string;
  href?: ReviewActionHref;
} {
  switch (errorMessage) {
    case "authentication_required":
      return {
        message: "Your session has expired. Sign in again before submitting.",
      };
    case "email_unconfirmed":
      return {
        message: "Confirm your email before submitting your profile.",
      };
    case "account_not_found":
    case "profile_not_found":
      return {
        message:
          "We couldn't find your member profile. Refresh the page or contact support.",
      };
    case "phone_unverified":
      return {
        message: "Verify your current phone number before submitting.",
        href: "/onboarding/basic",
      };
    case "photos_incomplete":
      return {
        message:
          "Add 1 to 5 active photos, keep exactly one primary photo, and make sure the primary photo is pending or approved.",
        href: "/onboarding/photos",
      };
    case "photos_rejected_require_removal":
      return {
        message:
          "Remove each rejected active photo before resubmitting. You can upload a replacement from your Photos page.",
        href: "/onboarding/photos",
      };
    case "required_consent_document_unconfigured":
      return {
        message:
          "A required consent document is not currently published. Refresh the page or contact support.",
      };
    case "required_consent_missing_or_withdrawn":
      return {
        message:
          "Accept each current required consent document below before submitting.",
      };
    case "basic_fields_incomplete":
      return {
        message:
          "Complete your display name, date of birth, gender, height, marital status, and legal first and last name.",
        href: "/onboarding/basic",
      };
    case "minimum_age_not_met":
      return {
        message: "Your date of birth must show that you are at least 18.",
        href: "/onboarding/basic",
      };
    case "location_incomplete":
      return {
        message:
          "Complete your country of residence, state or province, city, and Indian-origin Yes/No answer. Indian state or region and family city or region of origin are optional.",
        href: "/onboarding/location",
      };
    case "christian_faith_incomplete":
      return {
        message:
          "Confirm that you identify as Christian, then complete denomination, baptism, faith importance, and faith journey. If you choose Other for denomination, enter its name.",
        href: "/onboarding/faith",
      };
    case "church_information_incomplete":
      return {
        message:
          "Choose your current church status. If you attend a church, complete its name, country, city, attendance frequency, and ministry involvement; add a ministry description when you answer Yes.",
        href: "/onboarding/church",
      };
    case "education_and_career_incomplete":
      return {
        message:
          "Complete your education level, occupation category and title, employment status, and mother tongue.",
        href: "/onboarding/education",
      };
    case "family_and_lifestyle_incomplete":
      return {
        message:
          "Complete About me, relocation willingness, smoking, alcohol use, and whether you have children. If Yes, also provide the number of children and where they live.",
        href: "/onboarding/family",
      };
    case "partner_preferences_incomplete":
      return {
        message:
          "Complete Partner Preferences: provide both minimum and maximum ages from 18 to 100 (choose Any adult age for 18-100) and add your faith expectations.",
        href: "/onboarding/preferences",
      };
    case "account_not_eligible_for_submission":
    case "member_role_required":
    case "profile_state_invalid":
      return {
        message:
          "Your profile is not eligible for submission in its current status. Refresh the page or contact support.",
      };
    default:
      return {
        message: "We couldn't submit your profile. Refresh the page and try again.",
      };
  }
}

export async function acceptCurrentConsentAction(
  previousState: ReviewActionState,
  formData: FormData,
): Promise<ReviewActionState> {
  void previousState;
  const access = await requireOnboardingPageAccess();
  if (access.status !== "authenticated") {
    return failure("Your sign-in is temporarily unavailable. Refresh and try again.");
  }

  if (formData.get("acceptance") !== "on") {
    return failure("Check the box to confirm your explicit acceptance.");
  }

  const documentId = formData.get("documentId");
  if (typeof documentId !== "string" || !UUID_PATTERN.test(documentId)) {
    return failure("This consent document is invalid. Refresh to try again.");
  }

  try {
    const { data, error } = await access.supabase
      .from("consent_documents")
      .select("id")
      .eq("id", documentId)
      .eq("is_current", true)
      .lte("effective_at", new Date().toISOString())
      .maybeSingle();
    if (error) {
      logActionFailure("consent_document_lookup", error.code);
      return failure(
        "We couldn't verify this consent document. Refresh and try again.",
      );
    }
    if (!data || data.id !== documentId) {
      return failure(
        "This consent document is no longer current. Refresh to see the latest documents.",
      );
    }
  } catch {
    console.error("Consent document lookup was unavailable.");
    return failure(
      "We couldn't verify this consent document. Refresh and try again.",
    );
  }

  try {
    const { error } = await access.supabase.rpc("accept_current_consent", {
      p_document_id: documentId,
    });
    if (error) {
      logActionFailure("consent_acceptance", error.code);
      return failure(consentErrorMessage(error.message));
    }
  } catch {
    console.error("Consent acceptance RPC was unavailable.");
    return failure("We couldn't record your consent. Refresh the page and try again.");
  }

  revalidatePath("/onboarding/review");
  return { status: "success", message: "Your consent has been recorded." };
}

export async function submitProfileForReviewAction(
  previousState: ReviewActionState,
  _formData: FormData,
): Promise<ReviewActionState> {
  void previousState;
  void _formData;
  const access = await requireOnboardingPageAccess();
  if (access.status !== "authenticated") {
    return failure("Your sign-in is temporarily unavailable. Refresh and try again.");
  }

  try {
    const { error } = await access.supabase.rpc("submit_profile_for_review");
    if (error) {
      logActionFailure("profile_submission", error.code);
      const details = submissionErrorDetails(error.message);
      return failure(details.message, details.href);
    }
  } catch {
    console.error("Profile submission RPC was unavailable.");
    return failure("We couldn't submit your profile. Refresh the page and try again.");
  }

  revalidatePath("/onboarding/review");
  return {
    status: "success",
    message: "Your profile has been submitted for review.",
  };
}
