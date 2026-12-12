import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import DiscoveryAccessMessage from "@/app/account/_components/discovery-access-message";
import MemberShell from "@/app/account/_components/member-shell";
import SecurePhotoPreview from "@/app/account/_components/secure-photo-preview";
import ProfileInteractionControls from "@/app/account/interactions/_components/profile-interaction-controls";
import { requireMemberPageAccess } from "@/lib/member/page-access";
import {
  getDashboardState,
  loadOwnMembershipSummary,
} from "@/lib/member/dashboard";
import { loadDiscoverableProfile } from "@/lib/member/discovery";
import {
  DENOMINATION_OPTIONS,
  EDUCATION_LEVEL_OPTIONS,
  FAITH_IMPORTANCE_OPTIONS,
  getCountryOptions,
  getOptionLabel,
  LANGUAGE_OPTIONS,
  MARITAL_STATUS_OPTIONS,
  RELOCATION_OPTIONS,
} from "@/lib/onboarding/options";

type DiscoverableProfilePageProps = {
  params: Promise<{ profileId: string }>;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const countryNames: Map<string, string> = new Map(
  getCountryOptions().map(({ value, label }) => [value, label]),
);

export default function DiscoverableProfilePage(
  props: DiscoverableProfilePageProps,
) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Loading profile details...</p>
        </main>
      }
    >
      <DiscoverableProfilePageContent params={props.params} />
    </Suspense>
  );
}

async function DiscoverableProfilePageContent({
  params,
}: DiscoverableProfilePageProps) {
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

  const { profileId } = await params;
  if (!UUID_PATTERN.test(profileId)) {
    notFound();
  }

  const membershipResult = await loadOwnMembershipSummary(access.supabase);
  if (!membershipResult.ok) {
    return (
      <MemberShell email={access.email} title="Profile">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t confirm your discovery eligibility. No profile details
          were loaded.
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
      <MemberShell email={access.email} title="Profile">
        <DiscoveryAccessMessage state={state} />
      </MemberShell>
    );
  }

  const result = await loadDiscoverableProfile(access.supabase, profileId);
  if (!result.ok) {
    return (
      <MemberShell email={access.email} title="Profile">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          This profile is temporarily unavailable. It may no longer be eligible
          for discovery.
        </p>
      </MemberShell>
    );
  }
  if (!result.profile) {
    notFound();
  }

  const profile = result.profile;
  const location = [
    profile.city,
    profile.stateProvince,
    countryNames.get(profile.countryCode) ?? profile.countryCode,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <MemberShell
      description="Only approved profile details and approved photos are shown. Contact information remains private."
      email={access.email}
      title={`${profile.displayFirstName}, ${profile.age}`}
    >
      <section className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:p-7">
        <p className="text-sm text-slate-600">{location}</p>
        <dl className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <ProfileField
            label="Gender"
            value={profile.gender === "male" ? "Male" : "Female"}
          />
          <ProfileField
            label="Marital status"
            value={
              profile.maritalStatus
                ? getOptionLabel(MARITAL_STATUS_OPTIONS, profile.maritalStatus)
                : null
            }
          />
          <ProfileField
            label="Height"
            value={profile.heightCm ? `${profile.heightCm} cm` : null}
          />
          <ProfileField
            label="Denomination"
            value={
              profile.denominationCode
                ? getOptionLabel(
                    DENOMINATION_OPTIONS,
                    profile.denominationCode,
                  )
                : null
            }
          />
          <ProfileField
            label="Baptized"
            value={
              profile.baptized === null
                ? null
                : profile.baptized
                  ? "Yes"
                  : "No"
            }
          />
          <ProfileField
            label="Faith importance"
            value={
              profile.faithImportance
                ? getOptionLabel(
                    FAITH_IMPORTANCE_OPTIONS,
                    profile.faithImportance,
                  )
                : null
            }
          />
          <ProfileField
            label="Education"
            value={
              profile.educationLevel
                ? getOptionLabel(
                    EDUCATION_LEVEL_OPTIONS,
                    profile.educationLevel,
                  )
                : null
            }
          />
          <ProfileField label="Field of study" value={profile.fieldOfStudy} />
          <ProfileField
            label="Occupation"
            value={profile.occupationTitle ?? profile.occupationCategory}
          />
          <ProfileField
            label="Mother tongue"
            value={
              profile.motherTongueCode
                ? getOptionLabel(LANGUAGE_OPTIONS, profile.motherTongueCode)
                : null
            }
          />
          <ProfileField
            label="Languages"
            value={
              profile.languages.length
                ? profile.languages
                    .map((language) => getOptionLabel(LANGUAGE_OPTIONS, language))
                    .join(", ")
                : null
            }
          />
          <ProfileField
            label="Willing to relocate"
            value={
              profile.willingToRelocate
                ? getOptionLabel(
                    RELOCATION_OPTIONS,
                    profile.willingToRelocate,
                  )
                : null
            }
          />
        </dl>
      </section>

      <section className="mt-5 rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:p-7">
        <h2 className="font-serif text-2xl font-semibold">Approved photos</h2>
        {profile.approvedPhotoIds.length > 0 ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {profile.approvedPhotoIds.map((photoId, index) => (
              <SecurePhotoPreview
                alt={`Approved profile photo ${index + 1}`}
                endpoint={`/api/discovery/profiles/${encodeURIComponent(profile.profileId)}/photos/${encodeURIComponent(photoId)}`}
                key={photoId}
              />
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-600">
            No approved photos are available.
          </p>
        )}
      </section>
      <ProfileInteractionControls profileId={profile.profileId} />
      <p className="mt-5 text-sm text-slate-600">
        Contact details are private and are not displayed in discovery.
      </p>
    </MemberShell>
  );
}

function ProfileField({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm text-[#18314f]">{value ?? "Not provided"}</dd>
    </div>
  );
}
