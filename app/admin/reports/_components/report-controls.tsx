"use client";

import { useActionState } from "react";
import { reviewMemberReportAction } from "../actions";
import {
  INITIAL_MEMBER_REPORT_ACTION_STATE,
  type MemberReportActionState,
} from "../reports-state";

function DecisionForm({
  decision,
  label,
  reportId,
}: {
  decision: "reviewed" | "closed";
  label: string;
  reportId: string;
}) {
  const [state, action, pending] = useActionState(
    reviewMemberReportAction,
    INITIAL_MEMBER_REPORT_ACTION_STATE,
  );

  return (
    <form action={action} className="space-y-2">
      <input name="reportId" type="hidden" value={reportId} />
      <input name="decision" type="hidden" value={decision} />
      <label className="grid gap-1 text-sm font-medium" htmlFor={`${reportId}-${decision}-notes`}>
        Internal notes (optional)
        <textarea
          className="min-h-16 rounded-lg border border-[#d8d2c7] p-3"
          id={`${reportId}-${decision}-notes`}
          maxLength={4000}
          name="internalNotes"
        />
      </label>
      <button
        className="inline-flex min-h-10 items-center rounded-lg border border-[#18314f] px-4 py-2 text-sm font-semibold text-[#18314f] disabled:opacity-60"
        disabled={pending}
        type="submit"
      >
        {pending ? "Saving..." : label}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}

export default function ReportControls({
  reportId,
  status,
}: {
  reportId: string;
  status: "pending" | "reviewed" | "closed";
}) {
  if (status === "closed") {
    return <p className="text-sm text-slate-600">This report is closed.</p>;
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {status === "pending" && (
        <DecisionForm
          decision="reviewed"
          label="Mark reviewed"
          reportId={reportId}
        />
      )}
      <DecisionForm decision="closed" label="Close report" reportId={reportId} />
    </div>
  );
}

function ActionMessage({ state }: { state: MemberReportActionState }) {
  if (!state.message) {
    return null;
  }
  return (
    <p
      aria-live="polite"
      className={state.status === "error" ? "text-sm text-red-700" : "text-sm text-slate-700"}
      role={state.status === "error" ? "alert" : "status"}
    >
      {state.message}
    </p>
  );
}
