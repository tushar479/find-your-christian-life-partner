import { Suspense } from "react";
import { connection } from "next/server";
import BasicForm from "@/app/onboarding/_components/basic-form";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import { loadBasicDraft } from "@/lib/onboarding/data";

export default function BasicOnboardingPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-600" role="status">
          Loading your private draft...
        </p>
      }
    >
      <BasicOnboardingPageContent />
    </Suspense>
  );
}

async function BasicOnboardingPageContent() {
  await connection();
  const access = await requireOnboardingPageAccess();

  if (access.status === "unavailable") {
    return (
      <OnboardingDataMessage
        message="We couldn't verify your sign-in. Refresh the page to try again."
        retryHref="/onboarding/basic"
        title="Your sign-in needs attention"
      />
    );
  }

  const draft = await loadBasicDraft(access.supabase, access.userId);
  if (!draft.ok) {
    return (
      <OnboardingDataMessage
        message="We couldn't load your saved information. Your draft has not been changed."
        retryHref="/onboarding/basic"
        title="Your draft is temporarily unavailable"
      />
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-[#18314f] sm:text-3xl">
          Basic Information
        </h2>
        <p className="mt-2 max-w-2xl leading-7 text-slate-700">
          Start with the personal details needed to create your matrimonial
          profile. You can save now and complete missing details later.
        </p>
      </div>
      <BasicForm initialValues={draft.values} />
    </div>
  );
}
