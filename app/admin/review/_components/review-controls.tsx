"use client";

import Image from "next/image";
import { useActionState } from "react";
import {
  reviewPhotoAction,
  reviewProfileAction,
} from "../actions";
import {
  INITIAL_ADMIN_REVIEW_ACTION_STATE,
  type AdminReviewActionState,
  type AdminProfileDetails,
  type AdminReviewPhoto,
  type ApprovedMemberPhotoReview,
  photoFramingReviewLabel,
} from "../review-state";
import { formatSubmittedAt } from "./submitted-at";

function ActionMessage({
  state,
}: {
  state: AdminReviewActionState;
}) {
  if (!state.message) {
    return null;
  }
  return (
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
  );
}

function ProfileDecisionForm({
  userId,
  decision,
  label,
  needsMessage = false,
}: {
  userId: string;
  decision: "approved" | "changes_required" | "rejected";
  label: string;
  needsMessage?: boolean;
}) {
  const [state, action, pending] = useActionState(
    reviewProfileAction,
    INITIAL_ADMIN_REVIEW_ACTION_STATE,
  );

  return (
    <form action={action} className="space-y-2">
      <input name="userId" type="hidden" value={userId} />
      <input name="decision" type="hidden" value={decision} />
      {needsMessage && (
        <>
          <label
            className="block text-sm font-medium text-slate-700"
            htmlFor={`${decision}-${userId}-message`}
          >
            Message to member
          </label>
          <textarea
            className="min-h-24 w-full rounded-lg border border-[#d8d2c7] p-3 text-sm"
            id={`${decision}-${userId}-message`}
            maxLength={2000}
            name="memberMessage"
            required
          />
          <label
            className="block text-sm font-medium text-slate-700"
            htmlFor={`${decision}-${userId}-reason`}
          >
            Reason code (optional)
          </label>
          <input
            className="min-h-10 w-full rounded-lg border border-[#d8d2c7] px-3 text-sm"
            id={`${decision}-${userId}-reason`}
            maxLength={80}
            name="reasonCode"
          />
        </>
      )}
      <label
        className="block text-sm font-medium text-slate-700"
        htmlFor={`${decision}-${userId}-notes`}
      >
        Internal notes (optional)
      </label>
      <textarea
        className="min-h-16 w-full rounded-lg border border-[#d8d2c7] p-3 text-sm"
        id={`${decision}-${userId}-notes`}
        maxLength={4000}
        name="internalNotes"
      />
      <button
        className="inline-flex min-h-10 items-center rounded-lg bg-[#18314f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Saving..." : label}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}

function PhotoDecisionForm({
  photo,
  decision,
}: {
  photo: AdminReviewPhoto;
  decision: "approved" | "rejected";
}) {
  const [state, action, pending] = useActionState(
    reviewPhotoAction,
    INITIAL_ADMIN_REVIEW_ACTION_STATE,
  );

  return (
    <form action={action} className="space-y-2">
      <input name="photoId" type="hidden" value={photo.id} />
      <input name="decision" type="hidden" value={decision} />
      {decision === "rejected" && (
        <>
          <label
            className="block text-sm font-medium text-slate-700"
            htmlFor={`photo-${photo.id}-reason`}
          >
            Reason for member
          </label>
          <textarea
            className="min-h-20 w-full rounded-lg border border-[#d8d2c7] p-3 text-sm"
            id={`photo-${photo.id}-reason`}
            maxLength={2000}
            name="rejectionReason"
            required
          />
        </>
      )}
      <button
        className="inline-flex min-h-10 items-center rounded-lg border border-[#d8d2c7] px-4 py-2 text-sm font-semibold text-[#18314f] disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending
          ? "Saving..."
          : decision === "approved"
            ? "Approve photo"
            : "Reject photo"}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}

function PhotoCard({
  photo,
  memberName,
}: {
  photo: AdminReviewPhoto;
  memberName: string | null;
}) {
  return (
    <article className="rounded-xl border border-[#e8e4dc] bg-white p-4">
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-[#f1eee7]">
          {photo.previewUrl ? (
            <Image
              alt={`${memberName ?? "Member"} photo ${photo.displayOrder}`}
              className="object-cover"
              fill
              sizes="160px"
              src={photo.previewUrl}
              unoptimized
            />
          ) : (
            <p className="flex h-full items-center justify-center p-4 text-center text-sm text-slate-600">
              Preview unavailable
            </p>
          )}
        </div>
        <div className="space-y-3">
          <p className="font-semibold text-[#18314f]">
            {memberName ?? "Member"} · Photo {photo.displayOrder}
            {photo.isPrimary ? " · Primary" : ""}
          </p>
          <p className="text-sm text-slate-700">
            Status: {photo.reviewStatus}
          </p>
          {(photo.isPrimary || photo.manualReviewRequested) && (
            <div className="rounded-lg border border-[#e8e4dc] bg-[#faf9f7] p-3">
              <p className="text-sm font-medium text-slate-700">
                Automated framing check (advisory):{" "}
                {photoFramingReviewLabel(
                  photo.framingStatus,
                  photo.manualReviewRequested,
                )}
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-600">
                This check does not verify identity or authenticity. Review the
                photograph itself; administrator approval is still required.
              </p>
            </div>
          )}
          {photo.reviewStatus === "pending" ? (
            <div className="grid gap-4 md:grid-cols-2">
              <PhotoDecisionForm decision="approved" photo={photo} />
              <PhotoDecisionForm decision="rejected" photo={photo} />
            </div>
          ) : photo.rejectionReason ? (
            <p className="text-sm text-slate-700">
              Prior member feedback: {photo.rejectionReason}
            </p>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function ProfileFields({ data }: { data: AdminProfileDetails["data"] }) {
  if (!data) {
    return (
      <p className="text-sm text-red-700">
        Profile details could not be loaded. Do not decide this profile until
        the data is available.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {Object.entries(data).map(([section, fields]) => (
        <section key={section}>
          <h4 className="font-semibold capitalize text-[#18314f]">
            {section}
          </h4>
          <dl className="mt-2 grid gap-2 sm:grid-cols-2">
            {Object.entries(fields).map(([key, value]) => (
              <div className="rounded-lg bg-[#faf9f7] p-3" key={key}>
                <dt className="text-xs font-semibold capitalize text-slate-600">
                  {key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}
                </dt>
                <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">
                  {value === null || value === ""
                    ? "Not provided"
                    : String(value)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

export function AdminProfileReviewCard({
  profile,
}: {
  profile: AdminProfileDetails;
}) {
  return (
    <article className="space-y-5 rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-sm">
      <header>
        <h3 className="text-xl font-semibold text-[#18314f]">
          {profile.displayName ?? "Profile"} · {profile.userId}
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          Submitted {formatSubmittedAt(profile.submittedAt)}
        </p>
      </header>
      <ProfileFields data={profile.data} />
      <section className="space-y-3">
        <h4 className="font-semibold text-[#18314f]">Active photos</h4>
        {profile.photos.length ? (
          profile.photos.map((photo) => (
            <PhotoCard
              key={photo.id}
              memberName={profile.displayName}
              photo={photo}
            />
          ))
        ) : (
          <p className="text-sm text-slate-600">No active photos found.</p>
        )}
      </section>
      <section className="space-y-4 border-t border-[#e8e4dc] pt-4">
        <h4 className="font-semibold text-[#18314f]">Profile decision</h4>
        <div className="grid gap-4 lg:grid-cols-3">
          <ProfileDecisionForm
            decision="approved"
            label="Approve profile"
            userId={profile.userId}
          />
          <ProfileDecisionForm
            decision="changes_required"
            label="Request changes"
            needsMessage
            userId={profile.userId}
          />
          <ProfileDecisionForm
            decision="rejected"
            label="Reject profile"
            needsMessage
            userId={profile.userId}
          />
        </div>
      </section>
    </article>
  );
}

export function ApprovedMemberPhotoCard({
  entry,
}: {
  entry: ApprovedMemberPhotoReview;
}) {
  return (
    <PhotoCard
      memberName={entry.displayName}
      photo={entry.photo}
    />
  );
}
