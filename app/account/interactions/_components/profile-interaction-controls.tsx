"use client";

import { useActionState } from "react";
import {
  blockMemberAction,
  reportMemberAction,
  sendMemberInterestAction,
} from "../actions";
import InteractionActionForm from "./interaction-action-form";

const INITIAL_STATE = { status: "idle" as const, message: "" };

export default function ProfileInteractionControls({
  profileId,
}: {
  profileId: string;
}) {
  const [reportState, reportFormAction, reportPending] = useActionState(
    reportMemberAction,
    INITIAL_STATE,
  );

  return (
    <section
      aria-labelledby="profile-interactions-heading"
      className="mt-5 grid gap-5 rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:p-7"
    >
      <div>
        <h2
          className="font-serif text-2xl font-semibold"
          id="profile-interactions-heading"
        >
          Member actions
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Contact information remains private. Accepted connections do not
          enable messaging or contact sharing.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <InteractionActionForm
          action={sendMemberInterestAction}
          buttonLabel="Send interest"
          profileId={profileId}
        />
        <InteractionActionForm
          action={blockMemberAction}
          buttonLabel="Block member"
          profileId={profileId}
        />
      </div>
      <form action={reportFormAction} className="grid gap-3">
        <input name="profileId" type="hidden" value={profileId} />
        <h3 className="font-semibold">Report this profile</h3>
        <label className="grid gap-1 text-sm font-medium" htmlFor="report-category">
          Reason
          <select
            className="min-h-11 rounded-lg border border-[#d8d2c7] bg-white px-3"
            id="report-category"
            name="category"
            required
          >
            <option value="">Select a reason</option>
            <option value="fake_profile">Fake profile</option>
            <option value="suspicious_behavior">Suspicious behavior</option>
            <option value="harassment">Harassment</option>
            <option value="inappropriate_content">Inappropriate content</option>
            <option value="misleading_information">Misleading information</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium" htmlFor="report-description">
          Details
          <textarea
            className="min-h-24 rounded-lg border border-[#d8d2c7] p-3"
            id="report-description"
            maxLength={2000}
            name="description"
            required
          />
        </label>
        <button
          className="inline-flex min-h-10 w-fit items-center rounded-lg border border-[#18314f] px-4 py-2 text-sm font-semibold text-[#18314f] disabled:opacity-60"
          disabled={reportPending}
          type="submit"
        >
          {reportPending ? "Submitting..." : "Submit private report"}
        </button>
        {reportState.message && (
          <p
            aria-live="polite"
            className={
              reportState.status === "error"
                ? "text-sm text-red-700"
                : "text-sm text-slate-700"
            }
            role={reportState.status === "error" ? "alert" : "status"}
          >
            {reportState.message}
          </p>
        )}
      </form>
    </section>
  );
}
