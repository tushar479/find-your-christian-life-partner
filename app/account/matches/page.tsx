import { Suspense } from "react";
import { connection } from "next/server";
import DiscoveryAccessMessage from "@/app/account/_components/discovery-access-message";
import DiscoveryPagination from "@/app/account/_components/discovery-pagination";
import DiscoveryProfileCard from "@/app/account/_components/discovery-profile-card";
import MemberShell from "@/app/account/_components/member-shell";
import { requireMemberPageAccess } from "@/lib/member/page-access";
import {
  getDashboardState,
  loadOwnMembershipSummary,
} from "@/lib/member/dashboard";
import {
  searchDiscoverableProfiles,
  type DiscoveryFilters,
} from "@/lib/member/discovery";

type MatchesPageProps = {
  searchParams: Promise<{ page?: string | string[] }>;
};

export default function RecommendedMatchesPage(props: MatchesPageProps) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Loading recommended matches...</p>
        </main>
      }
    >
      <RecommendedMatchesPageContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function RecommendedMatchesPageContent({
  searchParams,
}: MatchesPageProps) {
  await connection();
  const access = await requireMemberPageAccess();

  if (access.status === "unavailable") {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t verify your member access. Refresh the page to try
          again.
        </p>
      </main>
    );
  }

  const membershipResult = await loadOwnMembershipSummary(access.supabase);
  if (!membershipResult.ok) {
    return (
      <MemberShell email={access.email} title="Recommended Matches">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t confirm your discovery eligibility. No profiles were
          loaded.
        </p>
      </MemberShell>
    );
  }

  const state = getDashboardState(
    access.accountStatus,
    access.profileStatus,
    membershipResult.value.status,
    membershipResult.value.matchmakingAccess,
  );
  if (state !== "active" && state !== "temporary_access") {
    return (
      <MemberShell email={access.email} title="Recommended Matches">
        <DiscoveryAccessMessage state={state} />
      </MemberShell>
    );
  }

  const params = await searchParams;
  const pageValue = Array.isArray(params.page)
    ? params.page.length === 1
      ? params.page[0]
      : ""
    : params.page ?? "";
  const page = pageValue ? Number(pageValue) : 1;
  if (!Number.isInteger(page) || page < 1 || page > 50) {
    return (
      <MemberShell email={access.email} title="Recommended Matches">
        <p className="rounded-xl border border-red-300 bg-red-50 p-5 text-sm text-red-950" role="alert">
          The requested page number is invalid.
        </p>
      </MemberShell>
    );
  }

  const filters: DiscoveryFilters = {
    page,
    minimumAge: null,
    maximumAge: null,
    countryCode: null,
    stateProvince: null,
    city: null,
    educationLevel: null,
    denominationCode: null,
    baptized: null,
  };
  const result = await searchDiscoverableProfiles(
    access.supabase,
    "recommended",
    filters,
  );

  return (
    <MemberShell
      description="These results use your saved partner preferences. Use Search Profiles to choose independent filters."
      email={access.email}
      title="Recommended Matches"
    >
      {!result.ok ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          Recommended matches are temporarily unavailable. Refresh the page to
          try again.
        </p>
      ) : result.profiles.length === 0 ? (
        <p className="rounded-xl border border-[#e7e1d6] bg-white p-5 text-sm text-slate-600">
          No eligible profiles match your saved preferences right now. You can
          update them or broaden your search with explicit filters.
        </p>
      ) : (
        <>
          <p className="text-sm text-slate-600" role="status">
            Showing up to 20 recommended profiles.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {result.profiles.map((profile) => (
              <DiscoveryProfileCard key={profile.profileId} profile={profile} />
            ))}
          </div>
          <DiscoveryPagination
            filters={filters}
            hasNext={result.profiles.length === 20 && page < 50}
            pathname="/account/matches"
          />
        </>
      )}
    </MemberShell>
  );
}
