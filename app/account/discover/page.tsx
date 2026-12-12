import { Suspense } from "react";
import Link from "next/link";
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
import {
  DENOMINATION_OPTIONS,
  EDUCATION_LEVEL_OPTIONS,
  getCountryOptions,
} from "@/lib/onboarding/options";
import { isSupportedCountryCode } from "@/lib/onboarding/country-codes";

type DiscoverPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type ParsedSearch = {
  filters: DiscoveryFilters;
  values: Record<string, string>;
  errors: string[];
};

export default function DiscoverProfilesPage(props: DiscoverPageProps) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Loading profile search...</p>
        </main>
      }
    >
      <DiscoverProfilesPageContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function DiscoverProfilesPageContent({
  searchParams,
}: DiscoverPageProps) {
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
      <MemberShell email={access.email} title="Search Profiles">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t confirm your discovery eligibility. No profiles were
          loaded.
        </p>
      </MemberShell>
    );
  }

  const dashboardState = getDashboardState(
    access.accountStatus,
    access.profileStatus,
    membershipResult.value.status,
    membershipResult.value.matchmakingAccess,
  );
  if (dashboardState !== "active" && dashboardState !== "temporary_access") {
    return (
      <MemberShell email={access.email} title="Search Profiles">
        <DiscoveryAccessMessage state={dashboardState} />
      </MemberShell>
    );
  }

  const parsed = parseSearchParams(await searchParams);
  if (parsed.errors.length > 0) {
    return (
      <MemberShell
        description="Use filters you select here. Saved partner preferences are applied only in Recommended Matches."
        email={access.email}
        title="Search Profiles"
      >
        <SearchForm parsed={parsed} />
        <SearchErrors errors={parsed.errors} />
      </MemberShell>
    );
  }

  const result = await searchDiscoverableProfiles(
    access.supabase,
    "explore",
    parsed.filters,
  );

  return (
    <MemberShell
      description="Search with filters you choose. Saved partner preferences do not narrow these results."
      email={access.email}
      title="Search Profiles"
    >
      <SearchForm parsed={parsed} />
      {!result.ok ? (
        <p className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          Search is temporarily unavailable. Refresh the page to try again.
        </p>
      ) : result.profiles.length === 0 ? (
        <p className="mt-5 rounded-xl border border-[#e7e1d6] bg-white p-5 text-sm text-slate-600">
          No eligible profiles match these filters right now.
        </p>
      ) : (
        <>
          <p className="mt-5 text-sm text-slate-600" role="status">
            Showing up to 20 eligible profiles.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {result.profiles.map((profile) => (
              <DiscoveryProfileCard key={profile.profileId} profile={profile} />
            ))}
          </div>
          <DiscoveryPagination
            filters={parsed.filters}
            hasNext={result.profiles.length === 20 && parsed.filters.page < 50}
            pathname="/account/discover"
          />
        </>
      )}
    </MemberShell>
  );
}

function SearchForm({ parsed }: { parsed: ParsedSearch }) {
  return (
    <form
      action="/account/discover"
      className="grid gap-4 rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-3"
      method="get"
    >
      <label className="grid gap-1 text-sm font-medium">
        Minimum age
        <input
          className="min-h-11 rounded-lg border border-[#cbd2d9] px-3"
          max={100}
          min={18}
          name="minimumAge"
          type="number"
          defaultValue={parsed.values.minimumAge}
        />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Maximum age
        <input
          className="min-h-11 rounded-lg border border-[#cbd2d9] px-3"
          max={100}
          min={18}
          name="maximumAge"
          type="number"
          defaultValue={parsed.values.maximumAge}
        />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Country
        <select
          className="min-h-11 rounded-lg border border-[#cbd2d9] bg-white px-3"
          defaultValue={parsed.values.countryCode}
          name="countryCode"
        >
          <option value="">Any country</option>
          {getCountryOptions().map((country) => (
            <option key={country.value} value={country.value}>
              {country.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        State or province
        <input
          className="min-h-11 rounded-lg border border-[#cbd2d9] px-3"
          maxLength={100}
          name="stateProvince"
          type="text"
          defaultValue={parsed.values.stateProvince}
        />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        City
        <input
          className="min-h-11 rounded-lg border border-[#cbd2d9] px-3"
          maxLength={100}
          name="city"
          type="text"
          defaultValue={parsed.values.city}
        />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Education
        <select
          className="min-h-11 rounded-lg border border-[#cbd2d9] bg-white px-3"
          defaultValue={parsed.values.educationLevel}
          name="educationLevel"
        >
          <option value="">Any education</option>
          {EDUCATION_LEVEL_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Denomination
        <select
          className="min-h-11 rounded-lg border border-[#cbd2d9] bg-white px-3"
          defaultValue={parsed.values.denominationCode}
          name="denominationCode"
        >
          <option value="">Any denomination</option>
          {DENOMINATION_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Baptism
        <select
          className="min-h-11 rounded-lg border border-[#cbd2d9] bg-white px-3"
          defaultValue={parsed.values.baptized}
          name="baptized"
        >
          <option value="">Any</option>
          <option value="true">Baptized</option>
          <option value="false">Not baptized</option>
        </select>
      </label>
      <div className="flex items-end gap-3 sm:col-span-2 lg:col-span-3">
        <button
          className="min-h-11 rounded-lg bg-[#18314f] px-5 py-2 text-sm font-semibold text-white hover:bg-[#244466] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
          type="submit"
        >
          Search Profiles
        </button>
        <Link
          className="inline-flex min-h-11 items-center rounded-lg border border-[#d6c49e] px-4 py-2 text-sm font-semibold hover:bg-[#fbf8f0]"
          href="/account/discover"
        >
          Clear filters
        </Link>
      </div>
    </form>
  );
}

function SearchErrors({ errors }: { errors: string[] }) {
  return (
    <div
      className="mt-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-950"
      role="alert"
    >
      <p className="font-semibold">Review the search filters:</p>
      <ul className="mt-2 list-inside list-disc space-y-1">
        {errors.map((error) => (
          <li key={error}>{error}</li>
        ))}
      </ul>
    </div>
  );
}

function parseSearchParams(
  params: Record<string, string | string[] | undefined>,
): ParsedSearch {
  const errors: string[] = [];
  const values: Record<string, string> = {};
  const read = (key: string) => {
    const raw = params[key];
    if (Array.isArray(raw)) {
      if (raw.length !== 1) {
        errors.push(`Use only one ${key} value.`);
        return "";
      }
      values[key] = raw[0];
      return raw[0].trim();
    }
    values[key] = raw ?? "";
    return (raw ?? "").trim();
  };
  const parseAge = (key: string) => {
    const raw = read(key);
    if (!raw) {
      return null;
    }
    if (!/^\d{1,3}$/.test(raw)) {
      errors.push(`${key === "minimumAge" ? "Minimum" : "Maximum"} age must be a whole number from 18 to 100.`);
      return null;
    }
    const age = Number(raw);
    if (age < 18 || age > 100) {
      errors.push(`${key === "minimumAge" ? "Minimum" : "Maximum"} age must be from 18 to 100.`);
      return null;
    }
    return age;
  };
  const parseText = (key: string, label: string) => {
    const text = read(key);
    if (
      text &&
      (Array.from(text).length > 100 ||
        text !== text.trim() ||
        /[\u0000-\u001f\u007f-\u009f]/.test(text))
    ) {
      errors.push(`${label} must be 100 characters or fewer and contain no control characters.`);
      return null;
    }
    return text || null;
  };

  const pageRaw = read("page");
  const page = pageRaw ? Number(pageRaw) : 1;
  if (!Number.isInteger(page) || page < 1 || page > 50) {
    errors.push("Page number must be from 1 to 50.");
  }

  const minimumAge = parseAge("minimumAge");
  const maximumAge = parseAge("maximumAge");
  if (
    minimumAge !== null &&
    maximumAge !== null &&
    minimumAge > maximumAge
  ) {
    errors.push("Maximum age must be greater than or equal to minimum age.");
  }

  const countryRaw = read("countryCode");
  const countryCode = countryRaw ? countryRaw.toUpperCase() : null;
  if (countryCode && !isSupportedCountryCode(countryCode)) {
    errors.push("Choose an assigned ISO country code.");
  }

  const stateProvince = parseText("stateProvince", "State or province");
  const city = parseText("city", "City");
  const educationLevel = read("educationLevel") || null;
  if (
    educationLevel &&
    !EDUCATION_LEVEL_OPTIONS.some((option) => option.value === educationLevel)
  ) {
    errors.push("Choose an education level from the list.");
  }
  const denominationCode = read("denominationCode") || null;
  if (
    denominationCode &&
    !DENOMINATION_OPTIONS.some((option) => option.value === denominationCode)
  ) {
    errors.push("Choose a denomination from the list.");
  }
  const baptizedRaw = read("baptized");
  if (baptizedRaw && baptizedRaw !== "true" && baptizedRaw !== "false") {
    errors.push("Choose a valid baptism filter.");
  }

  return {
    filters: {
      page: Number.isInteger(page) && page >= 1 && page <= 50 ? page : 1,
      minimumAge,
      maximumAge,
      countryCode,
      stateProvince,
      city,
      educationLevel,
      denominationCode,
      baptized:
        baptizedRaw === "true"
          ? true
          : baptizedRaw === "false"
            ? false
            : null,
    },
    values,
    errors: [...new Set(errors)],
  };
}
