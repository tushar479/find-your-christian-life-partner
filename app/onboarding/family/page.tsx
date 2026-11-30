import { Suspense } from "react";
import { connection } from "next/server";
import FamilyForm from "@/app/onboarding/_components/family-form";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import { loadFamilyDraft } from "@/lib/onboarding/data";

export default function FamilyOnboardingPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-600" role="status">
          Loading your private draft...
        </p>
      }
    >
      <FamilyOnboardingPageContent />
    </Suspense>
  );
}

async function FamilyOnboardingPageContent() {
  await connection();
  const access = await requireOnboardingPageAccess();

  if (access.status === "unavailable") {
    return (
      <OnboardingDataMessage
        message="We couldn't verify your sign-in. Refresh the page to try again."
        retryHref="/onboarding/family"
        title="Your sign-in needs attention"
      />
    );
  }

  const draft = await loadFamilyDraft(access.supabase, access.userId);
  if (!draft.ok) {
    return (
      <OnboardingDataMessage
        message="We couldn't load your saved information. Your draft has not been changed."
        retryHref="/onboarding/family"
        title="Your draft is temporarily unavailable"
      />
    );
  }

  return <FamilyForm initialValues={draft.values} />;
}
