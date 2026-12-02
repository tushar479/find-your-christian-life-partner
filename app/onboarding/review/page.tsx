import { Suspense } from "react";
import { connection } from "next/server";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import ProfileReview from "@/app/onboarding/_components/profile-review";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import {
  getResumeDestination,
  loadProfileReviewData,
} from "@/lib/onboarding/data";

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

  return (
    <ProfileReview
      allSectionsHaveSavedInformation={
        resume.values === "/onboarding/review"
      }
      data={review.values}
    />
  );
}
