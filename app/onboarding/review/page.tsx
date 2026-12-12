import { Suspense } from "react";
import { connection } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import ProfileReview from "@/app/onboarding/_components/profile-review";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import {
  getResumeDestination,
  loadProfileReviewData,
} from "@/lib/onboarding/data";
import {
  buildReviewReadiness,
  getCurrentPublishedConsentDocuments,
  type ConsentDocument,
} from "./review-state";

type ReviewSubmissionData = {
  documents: ConsentDocument[];
  acceptedDocumentIds: string[];
  phoneVerified: boolean;
  profileStatus: string;
  memberReviewMessage: string | null;
  readiness: ReturnType<typeof buildReviewReadiness>;
};

type ReviewSubmissionLoadResult =
  | { ok: true; values: ReviewSubmissionData }
  | { ok: false };

async function loadReviewSubmissionData(
  supabase: SupabaseClient,
  userId: string,
  allProfileSectionsComplete: boolean,
): Promise<ReviewSubmissionLoadResult> {
  const now = new Date();
  const [
    documentsResult,
    recordsResult,
    withdrawalsResult,
    contactResult,
    photosResult,
    accountResult,
    profileResult,
    adminCheckResult,
  ] = await Promise.all([
      supabase
        .from("consent_documents")
        .select("id,consent_type,version,document_url,effective_at,is_current")
        .eq("is_current", true)
        .lte("effective_at", now.toISOString())
        .order("consent_type"),
      supabase
        .from("consent_records")
        .select("id,document_id")
        .eq("user_id", userId),
      supabase
        .from("consent_withdrawals")
        .select("consent_record_id")
        .eq("user_id", userId),
      supabase
        .from("private_contacts")
        .select("phone_e164,verified_phone_e164,phone_verified_at")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("photos")
        .select("id,is_primary,framing_status,manual_review_requested")
        .eq("user_id", userId)
        .is("removed_at", null),
      supabase
        .from("users")
        .select("id,account_status")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("user_id,profile_status")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase.rpc("is_current_user_admin"),
    ]);

  const lookupErrors = [
    ["consent_documents", documentsResult.error],
    ["consent_records", recordsResult.error],
    ["consent_withdrawals", withdrawalsResult.error],
    ["private_contacts", contactResult.error],
    ["photos", photosResult.error],
    ["users", accountResult.error],
    ["profiles", profileResult.error],
    ["member_role_check", adminCheckResult.error],
  ] as const;

  if (lookupErrors.some(([, error]) => error)) {
    for (const [table, error] of lookupErrors) {
      if (error) {
        console.error("Unable to load profile submission readiness.", {
          table,
          code: error.code,
        });
      }
    }
    return { ok: false };
  }

  if (typeof adminCheckResult.data !== "boolean") {
    console.error("Unable to load profile submission readiness.", {
      table: "member_role_check",
      code: "invalid_result",
    });
    return { ok: false };
  }

  if (
    !accountResult.data ||
    accountResult.data.id !== userId ||
    !profileResult.data ||
    profileResult.data.user_id !== userId
  ) {
    return { ok: false };
  }

  const documents = getCurrentPublishedConsentDocuments(
    documentsResult.data ?? [],
    now.getTime(),
  );
  const withdrawnRecordIds = new Set(
    (withdrawalsResult.data ?? []).map(
      (withdrawal) => withdrawal.consent_record_id,
    ),
  );
  const acceptedDocumentIds = (recordsResult.data ?? [])
    .filter((record) => !withdrawnRecordIds.has(record.id))
    .map((record) => record.document_id);
  const phone = contactResult.data;
  const phoneVerified = Boolean(
    phone?.phone_e164 &&
      phone.verified_phone_e164 === phone.phone_e164 &&
      phone.phone_verified_at,
  );
  const photos = photosResult.data ?? [];
  let memberReviewMessage: string | null = null;
  if (
    profileResult.data.profile_status === "changes_required" ||
    profileResult.data.profile_status === "rejected"
  ) {
    const feedbackResult = await supabase.rpc(
      "get_own_profile_review_message",
    );
    if (feedbackResult.error) {
      console.error("Unable to load profile review feedback.", {
        table: "audit_log_feedback",
        code: feedbackResult.error.code,
      });
      return { ok: false };
    }
    if (
      feedbackResult.data !== null &&
      typeof feedbackResult.data !== "string"
    ) {
      console.error("Unable to load profile review feedback.", {
        table: "audit_log_feedback",
        code: "invalid_result",
      });
      return { ok: false };
    }
    memberReviewMessage = feedbackResult.data;
  }
  const readiness = buildReviewReadiness({
    allProfileSectionsComplete,
    emailConfirmed: true,
    phoneVerified,
    activePhotoCount: photos.length,
    primaryPhotoCount: photos.filter((photo) => photo.is_primary).length,
    primaryPhotoFramingReady: photos
      .filter((photo) => photo.is_primary)
      .some(
        (photo) =>
          photo.framing_status === "likely_full_body" ||
          photo.manual_review_requested === true,
      ),
    currentDocuments: documents,
    acceptedDocumentIds,
    role: adminCheckResult.data ? "admin" : "member",
    accountStatus: accountResult.data.account_status,
    profileStatus: profileResult.data.profile_status,
  });

  return {
    ok: true,
    values: {
      documents,
      acceptedDocumentIds,
      phoneVerified,
      profileStatus: profileResult.data.profile_status,
      memberReviewMessage,
      readiness,
    },
  };
}

export default function ProfileReviewPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-600" role="status">
          Loading your profile summary...
        </p>
      }
    >
      <ProfileReviewPageContent />
    </Suspense>
  );
}

async function ProfileReviewPageContent() {
  await connection();
  const access = await requireOnboardingPageAccess();

  if (access.status === "unavailable") {
    return (
      <OnboardingDataMessage
        message="We couldn't verify your sign-in. Refresh the page to try again."
        retryHref="/onboarding/review"
        title="Your sign-in needs attention"
      />
    );
  }

  const [review, resume] = await Promise.all([
    loadProfileReviewData(access.supabase, access.userId),
    getResumeDestination(access.supabase, access.userId),
  ]);

  if (!review.ok || !resume.ok) {
    return (
      <OnboardingDataMessage
        message="We couldn't load your saved information. Refresh the page to try again."
        retryHref="/onboarding/review"
        title="Your profile summary is temporarily unavailable"
      />
    );
  }

  const submission = await loadReviewSubmissionData(
    access.supabase,
    access.userId,
    resume.values === "/onboarding/review",
  );
  if (!submission.ok) {
    return (
      <OnboardingDataMessage
        message="We couldn't load your saved information. Refresh the page to try again."
        retryHref="/onboarding/review"
        title="Your profile summary is temporarily unavailable"
      />
    );
  }

  return (
    <ProfileReview
      allSectionsHaveSavedInformation={
        resume.values === "/onboarding/review"
      }
      incompleteProfileHref={
        resume.values === "/onboarding/review" ? undefined : resume.values
      }
      data={review.values}
      phoneVerified={submission.values.phoneVerified}
      profileStatus={submission.values.profileStatus}
      memberReviewMessage={submission.values.memberReviewMessage}
      consentDocuments={submission.values.documents}
      acceptedConsentDocumentIds={submission.values.acceptedDocumentIds}
      readiness={submission.values.readiness}
    />
  );
}
