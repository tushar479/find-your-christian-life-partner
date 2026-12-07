"use server";

import { revalidatePath } from "next/cache";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import type { ReviewActionState } from "./review-state";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function failure(message: string): ReviewActionState {
  return { status: "error", message };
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

function submissionErrorMessage(errorMessage: string) {
  switch (errorMessage) {
    case "email_unconfirmed":
      return "Confirm your email before submitting your profile.";
    case "phone_unverified":
      return "Verify your current phone number before submitting.";
    case "photos_incomplete":
      return "Add the required active photo and confirm a primary photo before submitting.";
    case "required_consent_document_unconfigured":
      return "Consent documents are being prepared. Final profile submission will become available once the required documents are published.";
    case "required_consent_missing_or_withdrawn":
      return "Accept each current required consent document before submitting.";
    case "basic_fields_incomplete":
    case "minimum_age_not_met":
    case "location_incomplete":
    case "christian_faith_incomplete":
    case "church_information_incomplete":
    case "education_and_career_incomplete":
    case "family_and_lifestyle_incomplete":
    case "partner_preferences_incomplete":
      return "Complete the required profile information before submitting.";
    case "account_not_eligible_for_submission":
    case "member_role_required":
    case "profile_state_invalid":
      return "Your profile is not eligible for submission in its current state.";
    default:
      return "We couldn't submit your profile. Refresh the page and try again.";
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
      return failure(submissionErrorMessage(error.message));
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
