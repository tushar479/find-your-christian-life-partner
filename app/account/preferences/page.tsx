import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import MemberShell from "@/app/account/_components/member-shell";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import PreferencesForm from "@/app/onboarding/_components/preferences-form";
import { requireMemberPageAccess } from "@/lib/member/page-access";
import {
  canEditPartnerPreferences,
  loadOwnMembershipSummary,
} from "@/lib/member/dashboard";
import { loadPreferencesDraft } from "@/lib/onboarding/data";
import { getCountryOptions } from "@/lib/onboarding/options";

export default function MemberPreferencesPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Loading your partner preferences...</p>
        </main>
      }
    >
      <MemberPreferencesPageContent />
    </Suspense>
  );
}

async function MemberPreferencesPageContent() {
  await connection();
  const access = await requireMemberPageAccess();

  if (access.status === "unavailable") {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t verify your account. Refresh the page to try again.
        </p>
      </main>
    );
  }

  const membershipResult = await loadOwnMembershipSummary(access.supabase);
  if (!membershipResult.ok) {
    return (
      <MemberShell email={access.email} title="Partner Preferences">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t confirm whether preferences can be edited. Refresh
          the page to try again.
        </p>
      </MemberShell>
    );
  }

  const canEdit = canEditPartnerPreferences(
    access.accountStatus,
    access.profileStatus,
    membershipResult.value.status,
    membershipResult.value.matchmakingAccess,
  );
  if (!canEdit) {
    return (
      <MemberShell
        description="Saved preferences affect recommended matches; Search Profiles uses only the filters you choose."
        email={access.email}
        title="Partner Preferences"
      >
        <section className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:p-7">
          <h2 className="font-serif text-2xl font-semibold">
            Preferences are read-only
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
            {access.profileStatus === "under_review"
              ? "Preferences cannot be changed while your profile is under review."
              : access.profileStatus === "approved" &&
                  membershipResult.value.status !== "active"
                ? "An active paid membership is required to change preferences for an approved profile."
                : "Preferences can be edited while completing a draft or requested profile correction."}
          </p>
        </section>
      </MemberShell>
    );
  }

  const draft = await loadPreferencesDraft(access.supabase, access.userId);
  if (!draft.ok) {
    return (
      <MemberShell email={access.email} title="Partner Preferences">
        <OnboardingDataMessage
          message="We couldn't load your saved preferences. No changes were made."
          retryHref="/account/preferences"
          title="Preferences are temporarily unavailable"
        />
      </MemberShell>
    );
  }

  return (
    <MemberShell
      description="Saved preferences are used for Recommended Matches. Search Profiles uses only the filters you choose."
      email={access.email}
      title="Partner Preferences"
    >
      <div className="mb-5">
        <Link
          className="text-sm font-semibold underline underline-offset-4"
          href="/account"
        >
          Back to dashboard
        </Link>
      </div>
      <PreferencesForm
        countries={getCountryOptions()}
        initialValues={draft.values}
        mode="dashboard"
      />
    </MemberShell>
  );
}
