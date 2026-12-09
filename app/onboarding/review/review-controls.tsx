"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  acceptCurrentConsentAction,
  submitProfileForReviewAction,
} from "./actions";
import {
  INITIAL_REVIEW_ACTION_STATE,
  NO_CURRENT_CONSENT_DOCUMENTS_MESSAGE,
  type ConsentDocument,
  type ReviewReadiness,
} from "./review-state";

const CONSENT_TITLES: Record<string, string> = {
  terms: "Terms of Service",
  privacy: "Privacy Policy",
  matrimonial_data_processing: "Matrimonial Data Processing",
  approved_profile_visibility: "Approved Profile Visibility",
  final_declaration: "Final Declaration",
};

function documentUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function ConsentDocumentCard({
  document,
  accepted,
  canAccept,
}: {
  document: ConsentDocument;
  accepted: boolean;
  canAccept: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    acceptCurrentConsentAction,
    INITIAL_REVIEW_ACTION_STATE,
  );
  const title =
    CONSENT_TITLES[document.consent_type] ??
    document.consent_type.replaceAll("_", " ");
  const safeUrl = documentUrl(document.document_url);
  const checkboxId = `accept-consent-${document.id}`;

  return (
    <li className="rounded-xl border border-[#e8e4dc] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold text-[#18314f]">{title}</h4>
          <p className="mt-1 text-sm text-slate-600">
            Version {document.version}
          </p>
        </div>
        <p className="text-sm font-medium text-slate-700" role="status">
          {accepted ? "Accepted" : "Not accepted"}
        </p>
      </div>

      {safeUrl ? (
        <a
          className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-[#18314f] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
          href={safeUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          View document
        </a>
      ) : (
        <p className="mt-2 text-sm text-slate-600">
          Document link is unavailable.
        </p>
      )}

      {!accepted && canAccept && (
        <form action={formAction} className="mt-3 space-y-3">
          <input name="documentId" type="hidden" value={document.id} />
          <label
            className="flex items-start gap-2 text-sm leading-6 text-slate-700"
            htmlFor={checkboxId}
          >
            <input
              className="mt-1 size-4 accent-[#18314f]"
              id={checkboxId}
              name="acceptance"
              required
              type="checkbox"
            />
            I confirm my acceptance of this document.
          </label>
          <button
            className="inline-flex min-h-11 items-center rounded-lg bg-[#18314f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#24476f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60"
            disabled={pending}
            type="submit"
          >
            {pending ? "Recording acceptance..." : "Accept"}
          </button>
        </form>
      )}

      {!accepted && !canAccept && (
        <p className="mt-3 text-sm text-slate-600">
          Acceptance is unavailable while this profile is not editable.
        </p>
      )}

      {state.message && (
        <p
          aria-live="polite"
          className={
            state.status === "error"
              ? "mt-3 text-sm text-red-700"
              : "mt-3 text-sm text-slate-700"
          }
          role={state.status === "error" ? "alert" : "status"}
        >
          {state.message}
        </p>
      )}
    </li>
  );
}

export default function ReviewControls({
  documents,
  acceptedDocumentIds,
  readiness,
}: {
  documents: ConsentDocument[];
  acceptedDocumentIds: string[];
  readiness: ReviewReadiness;
}) {
  const [submissionState, submissionAction, submissionPending] =
    useActionState(submitProfileForReviewAction, INITIAL_REVIEW_ACTION_STATE);
  const acceptedIds = new Set(acceptedDocumentIds);

  return (
    <div className="space-y-5">
      <section
        aria-labelledby="submission-readiness-heading"
        className="rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-sm sm:p-7"
      >
        <h3
          className="text-lg font-semibold tracking-tight text-[#18314f] sm:text-xl"
          id="submission-readiness-heading"
        >
          Submission readiness
        </h3>
        <ul className="mt-4 space-y-3">
          {readiness.checks.map((check) => (
            <li
              className="flex items-center justify-between gap-3 text-sm"
              key={check.key}
            >
              <span className="text-slate-700">{check.label}</span>
              <span
                className={
                  check.ready
                    ? "shrink-0 font-medium text-green-800"
                    : "shrink-0 font-medium text-slate-600"
                }
              >
                {check.ready ? "Complete" : "Incomplete"}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs leading-5 text-slate-500">
          The submission check is enforced by the database when you submit.
        </p>
      </section>

      <section
        aria-labelledby="consent-documents-heading"
        className="rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-sm sm:p-7"
      >
        <h3
          className="text-lg font-semibold tracking-tight text-[#18314f] sm:text-xl"
          id="consent-documents-heading"
        >
          Consent and declarations
        </h3>
        {readiness.hasNoCurrentConsentDocuments ? (
          <p
            className="mt-3 rounded-xl border border-[#e5d9bd] bg-[#fbf8f0] px-4 py-3 text-sm leading-6 text-[#5b4827]"
            role="status"
          >
            {NO_CURRENT_CONSENT_DOCUMENTS_MESSAGE}
          </p>
        ) : (
          <>
            {!readiness.allRequiredDocumentsPublished && (
              <p
                className="mt-3 text-sm leading-6 text-slate-700"
                role="status"
              >
                Some required documents have not been published yet. Final
                submission will remain unavailable until all required
                documents are current.
              </p>
            )}
            <ul className="mt-4 space-y-3">
              {documents.map((document) => (
                <ConsentDocumentCard
                  accepted={acceptedIds.has(document.id)}
                  canAccept={readiness.canAcceptConsent}
                  document={document}
                  key={document.id}
                />
              ))}
            </ul>
          </>
        )}
      </section>

      {!readiness.isReadOnly && (
        <section
          aria-labelledby="final-submission-heading"
          className="rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-sm sm:p-7"
        >
          <h3
            className="text-lg font-semibold tracking-tight text-[#18314f] sm:text-xl"
            id="final-submission-heading"
          >
            Final profile submission
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            Submitting sends your profile to an administrator for review.
            Membership payment is handled after approval.
          </p>
          <form action={submissionAction} className="mt-4">
            <button
              className="inline-flex min-h-11 items-center rounded-lg bg-[#18314f] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#24476f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!readiness.canSubmit || submissionPending}
              type="submit"
            >
              {submissionPending ? "Submitting..." : "Submit for Review"}
            </button>
          </form>
          {submissionState.message && (
            <p
              aria-live="polite"
              className={
                submissionState.status === "error"
                  ? "mt-3 text-sm text-red-700"
                  : "mt-3 text-sm text-slate-700"
              }
              role={submissionState.status === "error" ? "alert" : "status"}
            >
              {submissionState.message}
            </p>
          )}
          {submissionState.href && (
            <Link
              className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[#18314f] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
              href={submissionState.href}
            >
              Update the required information
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
