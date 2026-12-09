import Link from "next/link";
import type { ReactNode } from "react";
import type {
  OnboardingResumeRoute,
  ProfileReviewData,
} from "@/lib/onboarding/data";
import ReviewControls from "@/app/onboarding/review/review-controls";
import type {
  ConsentDocument,
  ReviewReadiness,
} from "@/app/onboarding/review/review-state";

type ReviewRoute =
  | "/onboarding/basic"
  | "/onboarding/location"
  | "/onboarding/faith"
  | "/onboarding/church"
  | "/onboarding/education"
  | "/onboarding/family"
  | "/onboarding/preferences";

type EditableProfileRoute = Exclude<
  OnboardingResumeRoute,
  "/onboarding/review"
>;

const ROUTE_LABELS: Record<EditableProfileRoute, string> = {
  "/onboarding/basic": "Basic Information",
  "/onboarding/location": "Location & Background",
  "/onboarding/faith": "Christian Faith",
  "/onboarding/church": "Church Information",
  "/onboarding/education": "Education & Career",
  "/onboarding/family": "Family & Lifestyle",
  "/onboarding/preferences": "Partner Preferences",
};

function PrivacyBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[#e5d9bd] bg-[#fbf8f0] px-2 py-0.5 text-xs font-medium text-[#765b2a]">
      {label}
    </span>
  );
}

function ReviewField({
  label,
  value,
  badges = [],
  emptyValue = "Not provided",
}: {
  label: string;
  value: string | null;
  badges?: string[];
  emptyValue?: string;
}) {
  return (
    <>
      <dt className="py-2 text-sm font-medium text-slate-600">
        <span>{label}</span>
        {badges.length > 0 && (
          <span className="mt-1 flex flex-wrap gap-1.5 sm:ml-2 sm:mt-0 sm:inline-flex">
            {badges.map((badge) => (
              <PrivacyBadge key={badge} label={badge} />
            ))}
          </span>
        )}
      </dt>
      <dd className="min-w-0 break-words whitespace-pre-wrap py-1 text-sm leading-6 text-slate-900 sm:py-2">
        {value ?? <span className="text-slate-500">{emptyValue}</span>}
      </dd>
    </>
  );
}

function ReviewSection({
  title,
  headingId,
  href,
  children,
  isPrivate = false,
  readOnly = false,
}: {
  title: string;
  headingId: string;
  href: ReviewRoute;
  children: ReactNode;
  isPrivate?: boolean;
  readOnly?: boolean;
}) {
  return (
    <section
      aria-labelledby={headingId}
      className="rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-sm sm:p-7"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3
            className="text-lg font-semibold tracking-tight text-[#18314f] sm:text-xl"
            id={headingId}
          >
            {title}
          </h3>
          {isPrivate && <PrivacyBadge label="Private" />}
        </div>
        {!readOnly && (
          <Link
            aria-label={`Edit ${title}`}
            className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-[#c8a562] px-4 py-2 text-sm font-semibold text-[#18314f] hover:bg-[#fbf8f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
            href={href}
          >
            Edit
          </Link>
        )}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function ReviewFields({ children }: { children: ReactNode }) {
  return (
    <dl className="grid min-w-0 grid-cols-1 gap-x-6 sm:grid-cols-[minmax(10rem,0.4fr)_minmax(0,1fr)]">
      {children}
    </dl>
  );
}

export default function ProfileReview({
  data,
  allSectionsHaveSavedInformation,
  incompleteProfileHref,
  phoneVerified,
  profileStatus,
  memberReviewMessage,
  consentDocuments,
  acceptedConsentDocumentIds,
  readiness,
}: {
  data: ProfileReviewData;
  allSectionsHaveSavedInformation: boolean;
  incompleteProfileHref?: EditableProfileRoute;
  phoneVerified: boolean;
  profileStatus: string;
  memberReviewMessage: string | null;
  consentDocuments: ConsentDocument[];
  acceptedConsentDocumentIds: string[];
  readiness: ReviewReadiness;
}) {
  const isUnderReview = profileStatus === "under_review";
  const isApproved = profileStatus === "approved";
  const changesRequested = profileStatus === "changes_required";
  const isRejected = profileStatus === "rejected";

  return (
    <div className="space-y-5">
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-2xl font-semibold tracking-tight text-[#18314f] sm:text-3xl">
          {isUnderReview ? "Submitted for Review" : "Review your profile"}
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-700 sm:text-base">
          {isUnderReview
            ? "Your profile is awaiting administrator review. You can view your saved information while editing is disabled."
            : isApproved
              ? "Your profile has been approved. Membership activation is pending payment verification."
              : isRejected
                ? "Your profile was not approved. Editing is unavailable in this status."
                : changesRequested
                  ? "An administrator requested changes. Update your profile and submit it again for review."
                  : "Review the information you've saved before moving to the next stage. You can return to any section to make changes until submission."}
        </p>
        {isUnderReview ? (
          <p
            className="mt-4 rounded-xl border border-[#e5d9bd] bg-[#fbf8f0] px-4 py-3 text-sm font-medium leading-6 text-[#5b4827]"
            role="status"
          >
            Submission status: Under review.
          </p>
        ) : changesRequested ? (
          <div
            className="mt-4 rounded-xl border border-[#e5d9bd] bg-[#fbf8f0] px-4 py-3 text-sm leading-6 text-[#5b4827]"
            role="status"
          >
            <p className="font-semibold">Submission status: Changes requested.</p>
            <p className="mt-2">
              {memberReviewMessage?.trim()
                ? memberReviewMessage
                : "No additional review guidance is available. Contact support before resubmitting."}
            </p>
          </div>
        ) : isRejected ? (
          <div
            className="mt-4 rounded-xl border border-[#e5d9bd] bg-[#fbf8f0] px-4 py-3 text-sm font-medium leading-6 text-[#5b4827]"
            role="status"
          >
            <p className="font-semibold">Submission status: Rejected.</p>
            <p className="mt-2">
              {memberReviewMessage?.trim()
                ? memberReviewMessage
                : "No additional review guidance is available. Contact support for next steps."}
            </p>
          </div>
        ) : !isApproved && (
          <p
            className="mt-4 rounded-xl border border-[#e5d9bd] bg-[#fbf8f0] px-4 py-3 text-sm font-medium leading-6 text-[#5b4827]"
            role="status"
          >
            Your profile has not been submitted for review yet.
          </p>
        )}
        <p className="mt-3 text-sm text-slate-600" role="status">
          {allSectionsHaveSavedInformation
            ? "All required profile information is complete."
            : "Some required profile information is incomplete."}
        </p>
        {!allSectionsHaveSavedInformation && incompleteProfileHref && (
          <p className="mt-2 text-sm leading-6 text-slate-700">
            Start with{" "}
            <Link
              className="font-semibold text-[#18314f] underline underline-offset-2"
              href={incompleteProfileHref}
            >
              {ROUTE_LABELS[incompleteProfileHref]}
            </Link>{" "}
            to complete the first missing section.
          </p>
        )}
      </header>

      <ReviewSection
        headingId="basic-information-heading"
        href="/onboarding/basic"
        readOnly={readiness.isReadOnly}
        title="Basic Information"
      >
        <ReviewFields>
          <ReviewField label="Display name" value={data.basic.displayName} />
          <ReviewField
            label="Age"
            value={data.basic.age === null ? null : String(data.basic.age)}
          />
          <ReviewField label="Gender" value={data.basic.gender} />
          <ReviewField label="Height" value={data.basic.height} />
          <ReviewField
            label="Marital status"
            value={data.basic.maritalStatus}
          />
        </ReviewFields>

        <div className="mt-5 border-t border-[#e8e4dc] pt-5">
          <h4 className="text-sm font-semibold text-[#18314f]">
            Private contact information
          </h4>
          <ReviewFields>
            <ReviewField label="Legal name" value={data.basic.legalName} />
            <ReviewField
              badges={["Private", phoneVerified ? "Verified" : "Not verified"]}
              label="Mobile number"
              value={data.basic.mobileNumber}
            />
          </ReviewFields>
          <p className="mt-2 text-xs leading-5 text-slate-500">
              {phoneVerified
                ? "Your current mobile number is verified."
                : "Your current mobile number still needs verification."}
          </p>
        </div>
      </ReviewSection>

      <ReviewSection
        headingId="location-background-heading"
        href="/onboarding/location"
        readOnly={readiness.isReadOnly}
        title="Location & Background"
      >
        <ReviewFields>
          <ReviewField
            label="Country of residence"
            value={data.location.country}
          />
          <ReviewField
            label="State / province"
            value={data.location.stateProvince}
          />
          <ReviewField label="City" value={data.location.city} />
          <ReviewField
            label="Of Indian origin?"
            value={data.location.isIndianOrigin}
          />
          {data.location.familyOriginState && (
            <ReviewField
              label="State or region of family origin"
              value={data.location.familyOriginState}
            />
          )}
          {data.location.familyOriginCity && (
            <ReviewField
              label="City or area of family origin"
              value={data.location.familyOriginCity}
            />
          )}
        </ReviewFields>
      </ReviewSection>

      <ReviewSection
        headingId="christian-faith-heading"
        href="/onboarding/faith"
        readOnly={readiness.isReadOnly}
        title="Christian Faith"
      >
        <ReviewFields>
          <ReviewField
            label="Identifies as Christian"
            value={data.faith.identifiesAsChristian}
          />
          <ReviewField label="Denomination" value={data.faith.denomination} />
          <ReviewField label="Baptized" value={data.faith.baptized} />
          <ReviewField
            label="Importance of faith"
            value={data.faith.faithImportance}
          />
          <ReviewField
            label="Faith journey"
            value={data.faith.faithJourney}
          />
        </ReviewFields>
      </ReviewSection>

      <ReviewSection
        headingId="church-information-heading"
        href="/onboarding/church"
        readOnly={readiness.isReadOnly}
        title="Church Information"
      >
        <ReviewFields>
          <ReviewField
            label="Current church status"
            value={data.church.currentStatus}
          />
          {data.church.isAttending && (
            <>
              <ReviewField
                badges={["Private before matching"]}
                label="Church name"
                value={data.church.name}
              />
              <ReviewField
                label="Church country"
                value={data.church.country}
              />
              {data.church.stateProvince && (
                <ReviewField
                  label="State / province"
                  value={data.church.stateProvince}
                />
              )}
              <ReviewField label="City" value={data.church.city} />
              {data.church.yearsAttending && (
                <ReviewField
                  label="Years attending"
                  value={data.church.yearsAttending}
                />
              )}
              {data.church.attendanceFrequency && (
                <ReviewField
                  label="Attendance frequency"
                  value={data.church.attendanceFrequency}
                />
              )}
              <ReviewField
                label="Ministry involvement"
                value={data.church.ministryInvolvement}
              />
              {data.church.ministryInvolvement === "Yes" && (
                <ReviewField
                  label="Ministry description"
                  value={data.church.ministryDescription}
                />
              )}
            </>
          )}
        </ReviewFields>
      </ReviewSection>

      <ReviewSection
        headingId="education-career-heading"
        href="/onboarding/education"
        readOnly={readiness.isReadOnly}
        title="Education & Career"
      >
        <ReviewFields>
          <ReviewField
            label="Highest education level"
            value={data.education.highestEducation}
          />
          {data.education.qualification && (
            <ReviewField
              label="Degree / qualification"
              value={data.education.qualification}
            />
          )}
          {data.education.fieldOfStudy && (
            <ReviewField
              label="Field of study"
              value={data.education.fieldOfStudy}
            />
          )}
          <ReviewField
            label="Occupation category"
            value={data.education.occupationCategory}
          />
          <ReviewField
            label="Occupation / profession"
            value={data.education.occupation}
          />
          {data.education.employmentStatus && (
            <ReviewField
              label="Employment status"
              value={data.education.employmentStatus}
            />
          )}
          <ReviewField
            label="Mother tongue"
            value={data.education.motherTongue}
          />
          {data.education.otherLanguages && (
            <ReviewField
              label="Other languages"
              value={data.education.otherLanguages}
            />
          )}
        </ReviewFields>
      </ReviewSection>

      <ReviewSection
        headingId="family-lifestyle-heading"
        href="/onboarding/family"
        readOnly={readiness.isReadOnly}
        title="Family & Lifestyle"
      >
        <ReviewFields>
          <ReviewField label="About me" value={data.family.aboutMe} />
          {data.family.christianBackground && (
            <ReviewField
              label="Christian family background"
              value={data.family.christianBackground}
            />
          )}
          <ReviewField
            label="Parents are Christian"
            value={data.family.parentsChristian}
          />
          {data.family.siblings !== null && (
            <ReviewField
              label="Number of siblings"
              value={data.family.siblings}
            />
          )}
          {data.family.location && (
            <ReviewField
              label="General family location"
              value={data.family.location}
            />
          )}
          {data.family.description && (
            <ReviewField
              label="About my family"
              value={data.family.description}
            />
          )}
          {data.family.values && (
            <ReviewField label="Family values" value={data.family.values} />
          )}
          {data.family.willingToRelocate && (
            <ReviewField
              label="Willing to relocate"
              value={data.family.willingToRelocate}
            />
          )}
          {data.family.smoking && (
            <ReviewField label="Smoking" value={data.family.smoking} />
          )}
          {data.family.alcoholUse && (
            <ReviewField label="Alcohol use" value={data.family.alcoholUse} />
          )}
          <ReviewField label="Has children" value={data.family.hasChildren} />
          {data.family.hasChildren === "Yes" && (
            <>
              <ReviewField
                label="Number of children"
                value={data.family.numberOfChildren}
              />
              <ReviewField
                label="Children living with me"
                value={data.family.childrenLivingWithMember}
              />
            </>
          )}
        </ReviewFields>
      </ReviewSection>

      <ReviewSection
        headingId="partner-preferences-heading"
        href="/onboarding/preferences"
        isPrivate
        readOnly={readiness.isReadOnly}
        title="Private partner preferences"
      >
        <p className="mb-4 text-sm leading-6 text-slate-600">
          These preferences are used for your matching and discovery
          experience. They are not displayed as part of your member profile.
        </p>
        <ReviewFields>
          <ReviewField
            label="Preferred age range"
            value={data.preferences.ageRange}
          />
          <ReviewField
            label="Preferred countries"
            value={data.preferences.countries}
          />
          <ReviewField
            label="Preferred states, provinces, or territories"
            value={data.preferences.states}
          />
          <ReviewField
            label="Preferred denominations"
            value={data.preferences.denominations}
          />
          <ReviewField
            label="Baptized-partner preference"
            value={data.preferences.baptizedRequirement}
          />
          <ReviewField
            label="Preferred marital statuses"
            value={data.preferences.maritalStatuses}
          />
          <ReviewField
            label="Preferred education levels"
            value={data.preferences.educationLevels}
          />
          <ReviewField
            label="Preferred languages"
            value={data.preferences.languages}
          />
          <ReviewField
            label="Relocation expectation"
            value={data.preferences.relocationExpectation}
          />
          <ReviewField
            label="Faith expectations"
            value={data.preferences.faithExpectations}
          />
          <ReviewField
            emptyValue="Not added"
            label="Other preferences"
            value={data.preferences.otherPreferences}
          />
        </ReviewFields>
      </ReviewSection>

      <ReviewControls
        acceptedDocumentIds={acceptedConsentDocumentIds}
        documents={consentDocuments}
        readiness={readiness}
      />

      {!readiness.isReadOnly && (
        <div className="pt-1">
          <Link
            className="inline-flex min-h-11 items-center rounded-lg border border-[#c8a562] px-4 py-2.5 text-sm font-semibold text-[#18314f] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
            href="/onboarding/preferences"
          >
            Back to Partner Preferences
          </Link>
        </div>
      )}
    </div>
  );
}
