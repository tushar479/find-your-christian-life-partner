import { Suspense } from "react";
import { connection } from "next/server";
import EducationForm from "@/app/onboarding/_components/education-form";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import { loadEducationDraft } from "@/lib/onboarding/data";

export default function EducationOnboardingPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-600" role="status">
          Loading your private draft...
        </p>
      }
    >
      <EducationOnboardingPageContent />
    </Suspense>
  );
}

async function EducationOnboardingPageContent() {
  await connection();
  const access = await requireOnboardingPageAccess();

  if (access.status === "unavailable") {
    return (
      <OnboardingDataMessage
        message="We couldn't verify your sign-in. Refresh the page to try again."
        retryHref="/onboarding/education"
        title="Your sign-in needs attention"
      />
    );
  }

  const draft = await loadEducationDraft(access.supabase, access.userId);
  if (!draft.ok) {
    return (
      <OnboardingDataMessage
        message="We couldn't load your saved information. Your draft has not been changed."
        retryHref="/onboarding/education"
        title="Your draft is temporarily unavailable"
      />
    );
  }

  return <EducationForm initialValues={draft.values} />;
}
