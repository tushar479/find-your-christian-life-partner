import { Suspense } from "react";
import { connection } from "next/server";
import FaithForm from "@/app/onboarding/_components/faith-form";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import { loadFaithDraft } from "@/lib/onboarding/data";

export default function FaithOnboardingPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-600" role="status">
          Loading your private draft...
        </p>
      }
    >
      <FaithOnboardingPageContent />
    </Suspense>
  );
}

async function FaithOnboardingPageContent() {
  await connection();
  const access = await requireOnboardingPageAccess();

  if (access.status === "unavailable") {
    return (
      <OnboardingDataMessage
        message="We couldn't verify your sign-in. Refresh the page to try again."
        retryHref="/onboarding/faith"
        title="Your sign-in needs attention"
      />
    );
  }

  const draft = await loadFaithDraft(access.supabase, access.userId);
  if (!draft.ok) {
    return (
      <OnboardingDataMessage
        message="We couldn't load your saved information. Your draft has not been changed."
        retryHref="/onboarding/faith"
        title="Your draft is temporarily unavailable"
      />
    );
  }

  return <FaithForm initialValues={draft.values} />;
}
