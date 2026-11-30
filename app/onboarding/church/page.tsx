import { Suspense } from "react";
import { connection } from "next/server";
import ChurchForm from "@/app/onboarding/_components/church-form";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import { loadChurchDraft } from "@/lib/onboarding/data";
import { getCountryOptions } from "@/lib/onboarding/options";

export default function ChurchOnboardingPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-600" role="status">
          Loading your private draft...
        </p>
      }
    >
      <ChurchOnboardingPageContent />
    </Suspense>
  );
}

async function ChurchOnboardingPageContent() {
  await connection();
  const access = await requireOnboardingPageAccess();

  if (access.status === "unavailable") {
    return (
      <OnboardingDataMessage
        message="We couldn't verify your sign-in. Refresh the page to try again."
        retryHref="/onboarding/church"
        title="Your sign-in needs attention"
      />
    );
  }

  const draft = await loadChurchDraft(access.supabase, access.userId);
  if (!draft.ok) {
    return (
      <OnboardingDataMessage
        message="We couldn't load your saved information. Your draft has not been changed."
        retryHref="/onboarding/church"
        title="Your draft is temporarily unavailable"
      />
    );
  }

  return (
    <ChurchForm
      countries={getCountryOptions()}
      initialValues={draft.values}
    />
  );
}
