import { Suspense } from "react";
import { connection } from "next/server";
import PreferencesForm from "@/app/onboarding/_components/preferences-form";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import { loadPreferencesDraft } from "@/lib/onboarding/data";
import { getCountryOptions } from "@/lib/onboarding/options";

export default function PreferencesOnboardingPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-600" role="status">
          Loading your private draft...
        </p>
      }
    >
      <PreferencesOnboardingPageContent />
    </Suspense>
  );
}

async function PreferencesOnboardingPageContent() {
  await connection();
  const access = await requireOnboardingPageAccess();

  if (access.status === "unavailable") {
    return (
      <OnboardingDataMessage
        message="We couldn't verify your sign-in. Refresh the page to try again."
        retryHref="/onboarding/preferences"
        title="Your sign-in needs attention"
      />
    );
  }

  const draft = await loadPreferencesDraft(access.supabase, access.userId);
  if (!draft.ok) {
    return (
      <OnboardingDataMessage
        message="We couldn't load your saved information. Your draft has not been changed."
        retryHref="/onboarding/preferences"
        title="Your draft is temporarily unavailable"
      />
    );
  }

  return (
    <PreferencesForm
      countries={getCountryOptions()}
      initialValues={draft.values}
    />
  );
}
