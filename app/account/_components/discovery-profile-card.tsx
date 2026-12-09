import Link from "next/link";
import SecurePhotoPreview from "@/app/account/_components/secure-photo-preview";
import {
  getCountryOptions,
  getOptionLabel,
  EDUCATION_LEVEL_OPTIONS,
  DENOMINATION_OPTIONS,
} from "@/lib/onboarding/options";
import type { DiscoveryProfile } from "@/lib/member/discovery";

const countryNames: Map<string, string> = new Map(
  getCountryOptions().map(({ value, label }) => [value, label]),
);

export default function DiscoveryProfileCard({
  profile,
}: {
  profile: DiscoveryProfile;
}) {
  const location = [
    profile.city,
    profile.stateProvince,
    countryNames.get(profile.countryCode) ?? profile.countryCode,
  ]
    .filter(Boolean)
    .join(", ");
  const photoEndpoint = profile.primaryPhotoId
    ? `/api/discovery/profiles/${encodeURIComponent(profile.profileId)}/photos/${encodeURIComponent(profile.primaryPhotoId)}`
    : null;

  return (
    <article className="overflow-hidden rounded-2xl border border-[#e7e1d6] bg-white shadow-sm">
      <div className="p-3">
        <SecurePhotoPreview
          alt={`Approved profile photo for ${profile.displayFirstName}`}
          endpoint={photoEndpoint}
          sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 320px"
        />
      </div>
      <div className="space-y-3 px-5 pb-5">
        <div>
          <h2 className="font-serif text-xl font-semibold">
            {profile.displayFirstName}, {profile.age}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{location}</p>
        </div>
        <dl className="grid gap-2 text-sm">
          {profile.denominationCode && (
            <div className="flex flex-wrap gap-1">
              <dt className="text-slate-500">Denomination:</dt>
              <dd>
                {getOptionLabel(
                  DENOMINATION_OPTIONS,
                  profile.denominationCode,
                )}
              </dd>
            </div>
          )}
          {profile.educationLevel && (
            <div className="flex flex-wrap gap-1">
              <dt className="text-slate-500">Education:</dt>
              <dd>
                {getOptionLabel(
                  EDUCATION_LEVEL_OPTIONS,
                  profile.educationLevel,
                )}
              </dd>
            </div>
          )}
        </dl>
        <p className="text-xs leading-5 text-slate-500">
          Contact information is private.
        </p>
        <Link
          className="inline-flex min-h-11 items-center rounded-lg bg-[#18314f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#244466] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
          href={`/account/discover/${encodeURIComponent(profile.profileId)}`}
        >
          View profile
        </Link>
      </div>
    </article>
  );
}
