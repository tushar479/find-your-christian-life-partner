import { Suspense } from "react";
import { connection } from "next/server";
import LocationForm from "@/app/onboarding/_components/location-form";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import { SUPPORTED_COUNTRY_CODES } from "@/lib/onboarding/country-codes";
import { loadLocationDraft } from "@/lib/onboarding/data";

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

export default function LocationOnboardingPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-600" role="status">
          Loading your private draft...
        </p>
      }
    >
      <LocationOnboardingPageContent />
    </Suspense>
  );
}

async function LocationOnboardingPageContent() {
  await connection();
  const countries = SUPPORTED_COUNTRY_CODES.map((value) => ({
    value,
    label: countryNames.of(value) ?? value,
  })).sort((left, right) => left.label.localeCompare(right.label, "en"));

  const access = await requireOnboardingPageAccess();

  if (access.status === "unavailable") {
    return (
      <OnboardingDataMessage
        message="We couldn't verify your sign-in. Refresh the page to try again."
        retryHref="/onboarding/location"
        title="Your sign-in needs attention"
      />
    );
  }

  const draft = await loadLocationDraft(access.supabase, access.userId);
  if (!draft.ok) {
    return (
      <OnboardingDataMessage
        message="We couldn't load your saved information. Your draft has not been changed."
        retryHref="/onboarding/location"
        title="Your draft is temporarily unavailable"
      />
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-[#18314f] sm:text-3xl">
          Location &amp; Indian Background
        </h2>
        <p className="mt-2 max-w-2xl leading-7 text-slate-700">
          Share your general current location and any relevant Indian region of
          origin. This step does not ask for a postal code or street address.
        </p>
      </div>
      <LocationForm countries={countries} initialValues={draft.values} />
    </div>
  );
}
