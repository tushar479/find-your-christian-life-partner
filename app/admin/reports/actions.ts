"use server";

import { revalidatePath } from "next/cache";
import { getAdminAccess } from "@/lib/admin/access";
import type { MemberReportActionState } from "./reports-state";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorState(message: string): MemberReportActionState {
  return { status: "error", message };
}

function logFailure(errorCode?: string) {
  console.error("Administrator member report action failed.", {
    code:
      errorCode && /^[0-9A-Z]{5}$/.test(errorCode.toUpperCase())
        ? errorCode.toUpperCase()
        : "unknown",
  });
}

export async function reviewMemberReportAction(
  previousState: MemberReportActionState,
  formData: FormData,
): Promise<MemberReportActionState> {
  void previousState;
  const access = await getAdminAccess();
  if (access.status !== "authorized") {
    return errorState(
      access.status === "unauthenticated"
        ? "Sign in with an administrator account to continue."
        : "Administrator access could not be verified.",
    );
  }

  const reportId = formData.get("reportId");
  const decision = formData.get("decision");
  const notes = formData.get("internalNotes");
  if (
    typeof reportId !== "string" ||
    !UUID_PATTERN.test(reportId) ||
    (decision !== "reviewed" && decision !== "closed") ||
    (notes !== null && typeof notes !== "string")
  ) {
    return errorState("The report review request is invalid. Refresh and try again.");
  }

  const internalNotes =
    typeof notes === "string" && notes.trim() ? notes.trim() : null;
  if (internalNotes !== null && internalNotes.length > 4000) {
    return errorState("Internal notes must be 4,000 characters or fewer.");
  }

  try {
    const { error } = await access.supabase.rpc(
      "admin_review_member_report",
      {
        p_report_id: reportId,
        p_decision: decision,
        p_internal_notes: internalNotes,
      },
    );
    if (error) {
      logFailure(error.code);
      return errorState(
        error.message === "member_report_not_found" ||
          error.message === "member_report_transition_invalid"
          ? "This report has changed. Refresh the queue before reviewing it."
          : "The report review could not be saved. Try again.",
      );
    }
  } catch {
    logFailure();
    return errorState("The report review could not be saved. Try again.");
  }

  revalidatePath("/admin/reports");
  return {
    status: "success",
    message:
      decision === "closed"
        ? "The report was closed."
        : "The report was marked reviewed.",
  };
}
