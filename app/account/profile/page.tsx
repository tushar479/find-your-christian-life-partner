import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import SecurePhotoPreview from "@/app/account/_components/secure-photo-preview";
import MemberShell from "@/app/account/_components/member-shell";
import { requireMemberPageAccess } from "@/lib/member/page-access";
import { loadProfileReviewData } from "@/lib/onboarding/data";

export default function MemberProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Loading your profile...</p>
        </main>
      }
    >
      <MemberProfilePageContent />
    </Suspense>
  );
}

async function MemberProfilePageContent() {
  await connection();
  const access = await requireMemberPageAccess();

  if (access.status === "unavailable") {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t verify your profile access. Refresh the page to try
          again.
        </p>
      </main>
    );
  }

  const [profileResult, photoResult] = await Promise.all([
    loadProfileReviewData(access.supabase, access.userId),
    access.supabase
      .from("photos")
      .select("id,is_primary,display_order,review_status")
      .eq("user_id", access.userId)
      .eq("review_status", "approved")
      .is("removed_at", null)
      .order("is_primary", { ascending: false })
      .order("display_order", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!profileResult.ok || photoResult.error) {
    if (photoResult.error) {
      console.error("Unable to load the member's approved profile photo.", {
        code: photoResult.error.code,
      });
    }
    return (
      <MemberShell email={access.email} title="My Profile">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          Your profile is temporarily unavailable. Your saved information has
          not been changed.
        </p>
      </MemberShell>
    );
  }

  const profile = profileResult.values;
  const primaryPhotoId =
    photoResult.data && typeof photoResult.data.id === "string"
      ? photoResult.data.id
      : null;

  return (
    <MemberShell
      description="Only you can see your private contact details on this page."
      email={access.email}
      title="My Profile"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm">
          <h2 className="font-serif text-xl font-semibold">Profile photo</h2>
          <div className="mt-4 max-w-sm">
            <SecurePhotoPreview
              alt="Your approved profile photo"
              endpoint={
                primaryPhotoId
                  ? `/api/photos/${encodeURIComponent(primaryPhotoId)}/preview`
                  : null
              }
            />
          </div>
          <Link
            className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
            href="/onboarding/photos"
          >
            Manage photos
          </Link>
        </section>

        <section className="space-y-5">
          <ProfileSection title="Basic information">
            <ProfileField label="Display name" value={profile.basic.displayName} />
            <ProfileField label="Age" value={profile.basic.age?.toString()} />
            <ProfileField label="Gender" value={profile.basic.gender} />
            <ProfileField label="Height" value={profile.basic.height} />
            <ProfileField
              label="Marital status"
              value={profile.basic.maritalStatus}
            />
          </ProfileSection>

          <ProfileSection title="Location">
            <ProfileField label="Country" value={profile.location.country} />
            <ProfileField
              label="State or province"
              value={profile.location.stateProvince}
            />
            <ProfileField label="City" value={profile.location.city} />
          </ProfileSection>

          <ProfileSection title="Faith and church">
            <ProfileField
              label="Christian faith confirmed"
              value={profile.faith.identifiesAsChristian}
            />
            <ProfileField
              label="Denomination"
              value={profile.faith.denomination}
            />
            <ProfileField label="Baptized" value={profile.faith.baptized} />
            <ProfileField
              label="Church attendance"
              value={profile.church.currentStatus}
            />
          </ProfileSection>

          <ProfileSection title="Education and work">
            <ProfileField
              label="Education"
              value={profile.education.highestEducation}
            />
            <ProfileField
              label="Occupation"
              value={profile.education.occupation}
            />
            <ProfileField
              label="Employment"
              value={profile.education.employmentStatus}
            />
            <ProfileField
              label="Languages"
              value={profile.education.otherLanguages}
            />
          </ProfileSection>

          <ProfileSection title="About and family">
            <ProfileField label="About me" value={profile.family.aboutMe} />
            <ProfileField
              label="Christian family background"
              value={profile.family.christianBackground}
            />
            <ProfileField label="Family values" value={profile.family.values} />
            <ProfileField
              label="Willing to relocate"
              value={profile.family.willingToRelocate}
            />
          </ProfileSection>

          <ProfileSection title="Private contact details">
            <ProfileField label="Legal name" value={profile.basic.legalName} />
            <ProfileField
              label="Mobile number"
              value={profile.basic.mobileNumber}
            />
            <p className="text-xs leading-5 text-slate-500">
              Contact information is not included in member search or profile
              details.
            </p>
          </ProfileSection>
        </section>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <Link
          className="inline-flex min-h-11 items-center rounded-lg border border-[#d6c49e] bg-white px-4 py-2 text-sm font-semibold hover:bg-[#fbf8f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
          href="/account/profile/edit"
        >
          Edit Profile
        </Link>
        <Link
          className="inline-flex min-h-11 items-center rounded-lg border border-[#d6c49e] bg-white px-4 py-2 text-sm font-semibold hover:bg-[#fbf8f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
          href="/account/preferences"
        >
          Partner Preferences
        </Link>
      </div>
    </MemberShell>
  );
}

function ProfileSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm">
      <h2 className="font-serif text-xl font-semibold">{title}</h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function ProfileField({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap text-sm text-[#18314f]">
        {value?.trim() || "Not provided"}
      </dd>
    </div>
  );
}
