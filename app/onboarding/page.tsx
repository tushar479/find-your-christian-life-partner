import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import { getResumeDestination } from "@/lib/onboarding/data";

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-600" role="status">
          Checking your saved progress...
        </p>
      }
    >
      <OnboardingPageContent />
    </Suspense>
  );
}

async function OnboardingPageContent() {
  await connection();
  const access = await requireOnboardingPageAccess();

  if (access.status === "unavailable") {
    return (
      <OnboardingDataMessage
        message="We couldn't verify your sign-in. Refresh the page to try again."
        retryHref="/onboarding"
        title="Your sign-in needs attention"
      />
    );
  }

  const resume = await getResumeDestination(access.supabase, access.userId);
  if (!resume.ok) {
    return (
      <OnboardingDataMessage
        message="We couldn't check your saved progress. Your draft has not been changed."
        retryHref="/onboarding"
        title="Your progress is temporarily unavailable"
      />
    );
  }

  redirect(resume.values);
}
