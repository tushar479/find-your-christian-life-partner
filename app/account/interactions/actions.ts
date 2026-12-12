"use server";

import { revalidatePath } from "next/cache";
import { getMemberDashboardAccess } from "@/lib/member/dashboard";
import type { MemberInteractionActionState } from "@/lib/member/interactions-state";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REPORT_CATEGORIES = new Set([
  "fake_profile",
  "suspicious_behavior",
  "harassment",
  "inappropriate_content",
  "misleading_information",
  "other",
]);

type RpcName =
  | "send_member_interest"
  | "accept_member_interest"
  | "decline_member_interest"
  | "withdraw_member_interest"
  | "block_member"
  | "unblock_member";

function errorState(message: string): MemberInteractionActionState {
  return { status: "error", message };
}

function valueFrom(formData: FormData, key: string): string | null {
  const value = formData.get(key);
  return typeof value === "string" ? value : null;
}

function logFailure(operation: string, errorCode?: string) {
  console.error("Member interaction action failed.", {
    operation,
    code:
      errorCode && /^[0-9A-Z]{5}$/.test(errorCode.toUpperCase())
        ? errorCode.toUpperCase()
        : "unknown",
  });
}

function rpcErrorMessage(message: string | undefined) {
  if (message === "member_interest_not_reopenable") {
    return "This interest has already received a final decision and cannot be reopened.";
  }
  if (message === "member_report_rate_limited") {
    return "You have reached the report limit. Please try again later.";
  }
  if (message === "member_report_invalid") {
    return "Check the report details and try again.";
  }
  if (message === "member_interaction_forbidden") {
    return "This action is unavailable. The profile or your eligibility may have changed.";
  }
  return "The action could not be completed. Refresh and try again.";
}

async function submitProfileAction(
  previousState: MemberInteractionActionState,
  formData: FormData,
  operation: RpcName,
  parameterName: string,
): Promise<MemberInteractionActionState> {
  void previousState;
  const profileId = valueFrom(formData, "profileId");
  if (!profileId || !UUID_PATTERN.test(profileId)) {
    return errorState("The profile reference is invalid. Refresh and try again.");
  }

  const access = await getMemberDashboardAccess();
  if (access.status !== "member") {
    return errorState("Sign in with an eligible member account to continue.");
  }

  try {
    const { error } = await access.supabase.rpc(operation, {
      [parameterName]: profileId,
    });
    if (error) {
      logFailure(operation, error.code);
      return errorState(rpcErrorMessage(error.message));
    }
  } catch {
    logFailure(operation);
    return errorState("The action could not be completed. Try again.");
  }

  revalidateInteractionPages();
  return {
    status: "success",
    message: operation === "send_member_interest"
      ? "Your interest has been sent."
      : operation === "accept_member_interest"
        ? "You're connected! Open your conversation to see any shared contact details."
        : operation === "decline_member_interest"
          ? "The interest was declined."
          : operation === "withdraw_member_interest"
            ? "Your interest was withdrawn."
            : operation === "block_member"
              ? "The member was blocked."
              : "The member was unblocked.",
  };
}

function revalidateInteractionPages() {
  revalidatePath("/account/interests/sent");
  revalidatePath("/account/interests/received");
  revalidatePath("/account/connections");
  revalidatePath("/account/blocked");
  revalidatePath("/account/messages");
  revalidatePath("/account/contact-sharing");
  revalidatePath("/account/notifications");
  revalidatePath("/account/discover");
  revalidatePath("/account/discover/[profileId]", "page");
}

export async function sendMemberInterestAction(
  previousState: MemberInteractionActionState,
  formData: FormData,
): Promise<MemberInteractionActionState> {
  return submitProfileAction(
    previousState,
    formData,
    "send_member_interest",
    "p_recipient_profile_id",
  );
}

export async function acceptMemberInterestAction(
  previousState: MemberInteractionActionState,
  formData: FormData,
): Promise<MemberInteractionActionState> {
  return submitProfileAction(
    previousState,
    formData,
    "accept_member_interest",
    "p_sender_profile_id",
  );
}

export async function declineMemberInterestAction(
  previousState: MemberInteractionActionState,
  formData: FormData,
): Promise<MemberInteractionActionState> {
  return submitProfileAction(
    previousState,
    formData,
    "decline_member_interest",
    "p_sender_profile_id",
  );
}

export async function withdrawMemberInterestAction(
  previousState: MemberInteractionActionState,
  formData: FormData,
): Promise<MemberInteractionActionState> {
  return submitProfileAction(
    previousState,
    formData,
    "withdraw_member_interest",
    "p_recipient_profile_id",
  );
}

export async function blockMemberAction(
  previousState: MemberInteractionActionState,
  formData: FormData,
): Promise<MemberInteractionActionState> {
  return submitProfileAction(
    previousState,
    formData,
    "block_member",
    "p_profile_id",
  );
}

export async function unblockMemberAction(
  previousState: MemberInteractionActionState,
  formData: FormData,
): Promise<MemberInteractionActionState> {
  return submitProfileAction(
    previousState,
    formData,
    "unblock_member",
    "p_profile_id",
  );
}

export async function reportMemberAction(
  previousState: MemberInteractionActionState,
  formData: FormData,
): Promise<MemberInteractionActionState> {
  void previousState;
  const profileId = valueFrom(formData, "profileId");
  const category = valueFrom(formData, "category");
  const description = valueFrom(formData, "description")?.trim();
  if (
    !profileId ||
    !UUID_PATTERN.test(profileId) ||
    !category ||
    !REPORT_CATEGORIES.has(category) ||
    !description ||
    description.length > 2000
  ) {
    return errorState("Check the report details and try again.");
  }

  const access = await getMemberDashboardAccess();
  if (access.status !== "member") {
    return errorState("Sign in with a member account to submit a report.");
  }

  try {
    const { error } = await access.supabase.rpc("report_member", {
      p_profile_id: profileId,
      p_category: category,
      p_description: description,
    });
    if (error) {
      logFailure("report_member", error.code);
      return errorState(rpcErrorMessage(error.message));
    }
  } catch {
    logFailure("report_member");
    return errorState("The report could not be submitted. Try again.");
  }

  revalidateInteractionPages();
  return {
    status: "success",
    message: "Your report was submitted for administrator review.",
  };
}
