import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import PhotoManagementClient, {
  type PhotoManagementPhoto,
} from "@/app/onboarding/photos/_components/photo-management-client";
import MemberShell from "@/app/account/_components/member-shell";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";

const DATABASE_ERROR_CODE_PATTERN = /^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/;

function sanitizedDatabaseErrorCode(code: string | undefined): string {
  const normalizedCode = code?.toUpperCase();
  return normalizedCode && DATABASE_ERROR_CODE_PATTERN.test(normalizedCode)
    ? normalizedCode
    : "unknown";
}

function isPhotoRow(value: unknown): value is PhotoManagementPhoto {
  if (!value || typeof value !== "object") {
    return false;
  }

  const photo = value as Record<string, unknown>;
  return (
    typeof photo.id === "string" &&
    typeof photo.is_primary === "boolean" &&
    typeof photo.display_order === "number" &&
    typeof photo.review_status === "string" &&
    (typeof photo.rejection_reason_to_member === "string" ||
      photo.rejection_reason_to_member === null)
  );
}

function readOnlyReason(
  accountStatus: string,
  profileStatus: string,
  hasActiveMembership: boolean,
) {
  if (accountStatus !== "pending") {
    if (accountStatus === "suspended") {
      return "Photo changes are unavailable while your account is suspended.";
    }
    if (accountStatus === "active") {
      return hasActiveMembership
        ? "Your approved photos are read-only until a replacement has been approved."
        : "An active membership is required to manage approved-member photos.";
    }
    return "Photo editing is currently unavailable for this account.";
  }

  if (profileStatus === "under_review") {
    return "Your profile is under review. Photo changes are read-only for now.";
  }
  if (profileStatus === "approved") {
    return "Your profile is approved. Photo changes are read-only.";
  }
  if (profileStatus === "rejected") {
    return "Your profile is not editable right now. Review the photo feedback below.";
  }
  if (profileStatus === "suspended") {
    return "Photo changes are unavailable while your profile is suspended.";
  }
  return "Photo editing is currently unavailable for this profile.";
}

export default function PhotoManagementPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-600" role="status">
          Loading your photos...
        </p>
      }
    >
      <PhotoManagementPageContent />
    </Suspense>
  );
}

async function PhotoManagementPageContent() {
  await connection();
  const access = await requireOnboardingPageAccess();

  if (access.status !== "authenticated") {
    return (
      <OnboardingDataMessage
        message="We couldn't verify your sign-in. Refresh the page to try again."
        retryHref="/onboarding/photos"
        title="Your sign-in needs attention"
      />
    );
  }

  const [
    accountResult,
    profileResult,
    photosResult,
    adminCheckResult,
    membershipResult,
  ] =
    await Promise.all([
      access.supabase
        .from("users")
        .select("id, account_status")
        .eq("id", access.userId)
        .maybeSingle(),
      access.supabase
        .from("profiles")
        .select("user_id, profile_status")
        .eq("user_id", access.userId)
        .maybeSingle(),
      access.supabase
        .from("photos")
        .select(
          "id, is_primary, display_order, review_status, rejection_reason_to_member",
        )
        .eq("user_id", access.userId)
        .is("removed_at", null)
        .order("display_order", { ascending: true }),
      access.supabase.rpc("is_current_user_admin"),
      access.supabase.rpc("current_user_has_active_membership"),
    ]);

  const lookupErrors = [
    ["account", accountResult.error],
    ["profile", profileResult.error],
    ["photos", photosResult.error],
    ["admin_check", adminCheckResult.error],
    ["membership_check", membershipResult.error],
  ] as const;
  let hasLookupError = false;
  for (const [lookup, error] of lookupErrors) {
    if (error) {
      hasLookupError = true;
      console.error("Photo management lookup failed.", {
        lookup,
        code: sanitizedDatabaseErrorCode(error.code),
      });
    }
  }

  if (
    hasLookupError ||
    typeof adminCheckResult.data !== "boolean" ||
    typeof membershipResult.data !== "boolean" ||
    adminCheckResult.data
  ) {
    if (!hasLookupError && typeof adminCheckResult.data !== "boolean") {
      console.error("Photo management lookup failed.", {
        lookup: "admin_check",
        code: "unknown",
      });
    }
    if (
      !hasLookupError &&
      typeof membershipResult.data !== "boolean"
    ) {
      console.error("Photo management lookup failed.", {
        lookup: "membership_check",
        code: "unknown",
      });
    }
    if (adminCheckResult.data) {
      notFound();
    }
    return (
      <OnboardingDataMessage
        message="We couldn't load your saved photos. Refresh the page to try again."
        retryHref="/onboarding/photos"
        title="Your photos are temporarily unavailable"
      />
    );
  }

  const account = accountResult.data;
  const profile = profileResult.data;
  const photoRows = photosResult.data;
  if (
    !account ||
    account.id !== access.userId ||
    typeof account.account_status !== "string" ||
    !profile ||
    profile.user_id !== access.userId ||
    typeof profile.profile_status !== "string" ||
    !Array.isArray(photoRows) ||
    !photoRows.every(isPhotoRow)
  ) {
    return (
      <OnboardingDataMessage
        message="We couldn't load your saved photos. Refresh the page to try again."
        retryHref="/onboarding/photos"
        title="Your photos are temporarily unavailable"
      />
    );
  }

  const isActiveMember =
    account.account_status === "active" &&
    profile.profile_status === "approved" &&
    membershipResult.data;
  const canEdit =
    (account.account_status === "pending" &&
      ["draft", "changes_required"].includes(profile.profile_status)) ||
    isActiveMember;

  return (
    <MemberShell
      description="Approved photos are shown through short-lived private previews. New or replacement photos remain subject to moderation."
      title="Manage Photos"
    >
      <PhotoManagementClient
        canEdit={canEdit}
        isActiveMember={isActiveMember}
        photos={photoRows}
        readOnlyMessage={
          canEdit
            ? null
            : readOnlyReason(
                account.account_status,
                profile.profile_status,
                membershipResult.data,
              )
        }
      />
    </MemberShell>
  );
}
