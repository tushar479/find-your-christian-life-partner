"use server";

import { revalidatePath } from "next/cache";
import { getAdminAccess } from "@/lib/admin/access";
import type { AdminReviewActionState } from "./review-state";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorState(message: string): AdminReviewActionState {
  return { status: "error", message };
}

function logReviewFailure(operation: string, errorCode?: string) {
  console.error("Administrator review action failed.", {
    operation,
    code:
      errorCode && /^[0-9A-Z]{5}$/.test(errorCode.toUpperCase())
        ? errorCode.toUpperCase()
        : "unknown",
  });
}

function accessError(status: string) {
  switch (status) {
    case "unauthenticated":
      return "Sign in with an administrator account to continue.";
    case "email-unconfirmed":
      return "Confirm your email before reviewing profiles.";
    case "forbidden":
      return "Administrator access is required.";
    default:
      return "Administrator access could not be verified. Try again.";
  }
}

export async function reviewProfileAction(
  previousState: AdminReviewActionState,
  formData: FormData,
): Promise<AdminReviewActionState> {
  void previousState;
  const access = await getAdminAccess();
  if (access.status !== "authorized") {
    return errorState(accessError(access.status));
  }

  const userId = formData.get("userId");
  const decision = formData.get("decision");
  const reasonCode = formData.get("reasonCode");
  const memberMessage = formData.get("memberMessage");
  const internalNotes = formData.get("internalNotes");
  if (
    typeof userId !== "string" ||
    !UUID_PATTERN.test(userId) ||
    (decision !== "approved" &&
      decision !== "changes_required" &&
      decision !== "rejected") ||
    (reasonCode !== null && typeof reasonCode !== "string") ||
    (memberMessage !== null && typeof memberMessage !== "string") ||
    (internalNotes !== null && typeof internalNotes !== "string")
  ) {
    return errorState("The review request is invalid. Refresh and try again.");
  }

  const normalizedReasonCode =
    typeof reasonCode === "string" && reasonCode.trim()
      ? reasonCode.trim()
      : null;
  const normalizedMemberMessage =
    typeof memberMessage === "string" && memberMessage.trim()
      ? memberMessage.trim()
      : null;
  const normalizedInternalNotes =
    typeof internalNotes === "string" && internalNotes.trim()
      ? internalNotes.trim()
      : null;

  if (
    (decision !== "approved" && !normalizedMemberMessage) ||
    (normalizedReasonCode !== null && normalizedReasonCode.length > 80) ||
    (normalizedMemberMessage !== null &&
      normalizedMemberMessage.length > 2000) ||
    (normalizedInternalNotes !== null && normalizedInternalNotes.length > 4000)
  ) {
    return errorState(
      decision !== "approved" && !normalizedMemberMessage
        ? "Add a clear explanation for the member before requesting changes or rejecting the profile."
        : "One of the review fields is too long. Shorten it and try again.",
    );
  }

  try {
    const { error } = await access.supabase.rpc("admin_review_profile", {
      p_user_id: userId,
      p_decision: decision,
      p_reason_code: normalizedReasonCode,
      p_member_message: normalizedMemberMessage,
      p_internal_notes: normalizedInternalNotes,
    });
    if (error) {
      logReviewFailure("profile", error.code);
      if (error.message === "profile_not_under_review") {
        return errorState(
          "This profile is no longer awaiting review. Refresh the queue.",
        );
      }
      if (error.message === "all_active_photos_must_be_approved") {
        return errorState(
          "Approve or remove every active photo before approving this profile.",
        );
      }
      return errorState("The profile review could not be saved. Try again.");
    }
  } catch {
    console.error("Administrator profile review was unavailable.");
    return errorState("The profile review could not be saved. Try again.");
  }

  revalidatePath("/admin/review");
  revalidatePath("/onboarding/review");
  return {
    status: "success",
    message: "Profile review saved.",
  };
}

export async function reviewPhotoAction(
  previousState: AdminReviewActionState,
  formData: FormData,
): Promise<AdminReviewActionState> {
  void previousState;
  const access = await getAdminAccess();
  if (access.status !== "authorized") {
    return errorState(accessError(access.status));
  }

  const photoId = formData.get("photoId");
  const decision = formData.get("decision");
  const rejectionReason = formData.get("rejectionReason");
  if (
    typeof photoId !== "string" ||
    !UUID_PATTERN.test(photoId) ||
    (decision !== "approved" && decision !== "rejected") ||
    (rejectionReason !== null && typeof rejectionReason !== "string")
  ) {
    return errorState("The photo review request is invalid. Refresh and try again.");
  }

  const normalizedReason =
    typeof rejectionReason === "string" && rejectionReason.trim()
      ? rejectionReason.trim()
      : null;
  if (
    (decision === "rejected" && !normalizedReason) ||
    (normalizedReason !== null && normalizedReason.length > 2000)
  ) {
    return errorState(
      decision === "rejected"
        ? "Add a clear reason for rejecting this photo."
        : "The rejection reason is too long.",
    );
  }

  try {
    const { error } = await access.supabase.rpc("admin_review_photo", {
      p_photo_id: photoId,
      p_decision: decision,
      p_rejection_reason_to_member: normalizedReason,
    });
    if (error) {
      logReviewFailure("photo", error.code);
      if (error.message === "profile_not_under_review") {
        return errorState(
          "This photo is no longer in the review queue. Refresh the page.",
        );
      }
      if (error.message === "photo_not_pending_or_active") {
        return errorState(
          "This photo has already been reviewed or removed. Refresh the queue.",
        );
      }
      return errorState("The photo review could not be saved. Try again.");
    }
  } catch {
    console.error("Administrator photo review was unavailable.");
    return errorState("The photo review could not be saved. Try again.");
  }

  revalidatePath("/admin/review");
  revalidatePath("/onboarding/photos");
  return {
    status: "success",
    message: "Photo review saved.",
  };
}

