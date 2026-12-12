export const REQUIRED_CONSENT_TYPES = [
  "terms",
  "privacy",
  "matrimonial_data_processing",
  "approved_profile_visibility",
  "final_declaration",
] as const;

export const NO_CURRENT_CONSENT_DOCUMENTS_MESSAGE =
  "Consent documents are being prepared. Final profile submission will become available once the required documents are published.";

export const INITIAL_REVIEW_ACTION_STATE: ReviewActionState = {
  status: "idle",
  message: "",
};

export type ReviewActionState = {
  status: "idle" | "success" | "error";
  message: string;
  href?: ReviewActionHref;
};

export type ReviewActionHref =
  | "/onboarding/basic"
  | "/onboarding/location"
  | "/onboarding/faith"
  | "/onboarding/church"
  | "/onboarding/education"
  | "/onboarding/family"
  | "/onboarding/preferences"
  | "/onboarding/photos";

export type ConsentDocument = {
  id: string;
  consent_type: string;
  version: string;
  document_url: string;
  effective_at: string;
  is_current: boolean;
};

export type ReviewReadinessInput = {
  allProfileSectionsComplete: boolean;
  emailConfirmed: boolean;
  phoneVerified: boolean;
  activePhotoCount: number;
  primaryPhotoCount: number;
  primaryPhotoFramingReady?: boolean;
  currentDocuments: readonly ConsentDocument[];
  acceptedDocumentIds: readonly string[];
  role: string | null;
  accountStatus: string | null;
  profileStatus: string | null;
};

export type ReviewReadiness = {
  checks: Array<{ key: string; label: string; ready: boolean }>;
  canAcceptConsent: boolean;
  canSubmit: boolean;
  hasNoCurrentConsentDocuments: boolean;
  allRequiredDocumentsPublished: boolean;
  isReadOnly: boolean;
};

const EDITABLE_PROFILE_STATUSES = new Set(["draft", "changes_required"]);

export function getCurrentPublishedConsentDocuments(
  documents: readonly ConsentDocument[],
  now = Date.now(),
) {
  return documents.filter((document) => {
    const effectiveAt = Date.parse(document.effective_at);
    return (
      document.is_current &&
      Number.isFinite(effectiveAt) &&
      effectiveAt <= now
    );
  });
}

export function buildReviewReadiness(
  input: ReviewReadinessInput,
): ReviewReadiness {
  const isEditable =
    input.accountStatus === "pending" &&
    input.role === "member" &&
    input.profileStatus !== null &&
    EDITABLE_PROFILE_STATUSES.has(input.profileStatus);

  const currentDocumentsByType = new Map(
    input.currentDocuments.map((document) => [
      document.consent_type,
      document,
    ]),
  );
  const allRequiredDocumentsPublished = REQUIRED_CONSENT_TYPES.every((type) =>
    currentDocumentsByType.has(type),
  );
  const acceptedDocumentIds = new Set(input.acceptedDocumentIds);
  const currentConsentsAccepted =
    allRequiredDocumentsPublished &&
    REQUIRED_CONSENT_TYPES.every((type) => {
      const document = currentDocumentsByType.get(type);
      return document !== undefined && acceptedDocumentIds.has(document.id);
    });

  const checks = [
    {
      key: "profile",
      label: "Required profile information",
      ready: input.allProfileSectionsComplete,
    },
    {
      key: "email",
      label: "Confirmed email",
      ready: input.emailConfirmed,
    },
    {
      key: "phone",
      label: "Verified current phone",
      ready: input.phoneVerified,
    },
    {
      key: "photos",
      label: "Required active photos",
      ready:
        input.activePhotoCount >= 1 &&
        input.activePhotoCount <= 5 &&
        input.primaryPhotoCount === 1 &&
        (input.primaryPhotoFramingReady !== false),
    },
    {
      key: "consent",
      label: "Current required consent acceptance",
      ready: currentConsentsAccepted,
    },
    {
      key: "eligibility",
      label: "Account and profile eligibility",
      ready: isEditable,
    },
  ];

  return {
    checks,
    canAcceptConsent:
      input.emailConfirmed &&
      isEditable &&
      input.currentDocuments.length > 0,
    canSubmit: checks.every((check) => check.ready),
    hasNoCurrentConsentDocuments: input.currentDocuments.length === 0,
    allRequiredDocumentsPublished,
    isReadOnly: !isEditable,
  };
}
