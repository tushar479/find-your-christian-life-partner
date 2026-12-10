"use server";

import { revalidatePath } from "next/cache";
import { getMemberDashboardAccess } from "@/lib/member/dashboard";
import type { MemberCommunicationActionState } from "@/lib/member/communications-state";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTACT_FIELDS = new Set(["email", "phone"]);

function state(
  status: MemberCommunicationActionState["status"],
  message: string,
  conversationId?: string,
): MemberCommunicationActionState {
  return {
    status,
    message,
    ...(conversationId ? { conversationId } : {}),
  };
}

function valueFrom(formData: FormData, key: string): string | null {
  const value = formData.get(key);
  return typeof value === "string" ? value : null;
}

function logFailure(operation: string, errorCode?: string) {
  console.error("Member communication action failed.", {
    operation,
    code:
      errorCode && /^[0-9A-Z]{5}$/.test(errorCode.toUpperCase())
        ? errorCode.toUpperCase()
        : "unknown",
  });
}

function errorMessage(message: string | undefined): string {
  if (message === "member_message_rate_limited") {
    return "You have reached the message limit. Please try again later.";
  }
  if (message === "member_message_invalid") {
    return "Messages must contain 1 to 2,000 characters.";
  }
  if (message === "member_message_idempotency_conflict") {
    return "This message could not be retried safely. Start a new message.";
  }
  if (message === "member_contact_phone_unverified") {
    return "Verify your phone number before choosing to share it.";
  }
  if (message === "member_contact_email_unavailable") {
    return "A confirmed email address is not available to share.";
  }
  if (message === "member_contact_sharing_request_final") {
    return "This request already has a final decision.";
  }
  if (
    message === "member_communication_forbidden" ||
    message === "member_conversation_unavailable" ||
    message === "member_contact_sharing_forbidden"
  ) {
    return "This action is unavailable. The connection or your eligibility may have changed.";
  }
  return "The action could not be completed. Refresh and try again.";
}

async function memberAccess(operation: string) {
  try {
    const access = await getMemberDashboardAccess();
    if (access.status === "member") {
      return access;
    }
    return null;
  } catch {
    logFailure(operation);
    return null;
  }
}

async function runRpc(
  operation: string,
  args: Record<string, unknown>,
): Promise<
  | { ok: true; data: unknown }
  | { ok: false; message: string }
> {
  const access = await memberAccess(operation);
  if (!access) {
    return {
      ok: false,
      message: "Sign in with a member account to continue.",
    };
  }

  try {
    const { data, error } = await access.supabase.rpc(operation, args);
    if (error) {
      logFailure(operation, error.code);
      return { ok: false, message: errorMessage(error.message) };
    }
    return { ok: true, data };
  } catch {
    logFailure(operation);
    return {
      ok: false,
      message: "The action could not be completed. Try again.",
    };
  }
}

function firstUuid(data: unknown): string | null {
  if (typeof data === "string" && UUID_PATTERN.test(data)) {
    return data;
  }
  if (
    Array.isArray(data) &&
    data.length > 0 &&
    data[0] !== null &&
    typeof data[0] === "object" &&
    "open_member_conversation" in data[0]
  ) {
    const value = data[0].open_member_conversation;
    return typeof value === "string" && UUID_PATTERN.test(value) ? value : null;
  }
  return null;
}

export async function openMemberConversationAction(
  _previousState: MemberCommunicationActionState,
  formData: FormData,
): Promise<MemberCommunicationActionState> {
  const profileId = valueFrom(formData, "profileId");
  if (!profileId || !UUID_PATTERN.test(profileId)) {
    return state("error", "The connection reference is invalid. Refresh and try again.");
  }

  const result = await runRpc("open_member_conversation", {
    p_peer_profile_id: profileId,
  });
  if (!result.ok) {
    return state("error", result.message);
  }
  const conversationId = firstUuid(result.data);
  if (!conversationId) {
    logFailure("open_member_conversation");
    return state("error", "The conversation could not be opened. Refresh and try again.");
  }

  revalidateCommunicationPages();
  return state("success", "Conversation ready.", conversationId);
}

export async function sendMemberMessageAction(
  _previousState: MemberCommunicationActionState,
  formData: FormData,
): Promise<MemberCommunicationActionState> {
  const conversationId = valueFrom(formData, "conversationId");
  const requestId = valueFrom(formData, "requestId");
  const body = valueFrom(formData, "body")?.trim();
  if (
    !conversationId ||
    !UUID_PATTERN.test(conversationId) ||
    !requestId ||
    !UUID_PATTERN.test(requestId) ||
    !body ||
    body.length > 2000
  ) {
    return state("error", "Messages must contain 1 to 2,000 characters.");
  }

  const result = await runRpc("send_member_message", {
    p_conversation_id: conversationId,
    p_body: body,
    p_client_request_id: requestId,
  });
  if (!result.ok) {
    return state("error", result.message);
  }

  revalidatePath("/account/messages");
  revalidatePath(`/account/messages/${conversationId}`);
  revalidatePath("/account/notifications");
  return state("success", "Message sent.");
}

export async function markMemberConversationReadAction(
  _previousState: MemberCommunicationActionState,
  formData: FormData,
): Promise<MemberCommunicationActionState> {
  const conversationId = valueFrom(formData, "conversationId");
  const messageNumber = valueFrom(formData, "messageNumber");
  if (
    !conversationId ||
    !UUID_PATTERN.test(conversationId) ||
    !messageNumber ||
    !/^(0|[1-9][0-9]*)$/.test(messageNumber)
  ) {
    return state("error", "The read position is invalid.");
  }

  const result = await runRpc("mark_member_conversation_read", {
    p_conversation_id: conversationId,
    p_message_number: messageNumber,
  });
  if (!result.ok) {
    return state("error", result.message);
  }
  if (result.data !== true) {
    return state("error", "This conversation is unavailable. Refresh and try again.");
  }

  revalidatePath("/account/messages");
  return state("success", "Read position updated.");
}

export async function requestMemberContactSharingAction(
  _previousState: MemberCommunicationActionState,
  formData: FormData,
): Promise<MemberCommunicationActionState> {
  const profileId = valueFrom(formData, "profileId");
  if (!profileId || !UUID_PATTERN.test(profileId)) {
    return state("error", "The connection reference is invalid.");
  }

  const result = await runRpc("request_member_contact_sharing", {
    p_peer_profile_id: profileId,
  });
  if (!result.ok) {
    return state("error", result.message);
  }

  revalidateCommunicationPages();
  return state("success", "Contact-sharing request sent.");
}

export async function respondMemberContactSharingAction(
  _previousState: MemberCommunicationActionState,
  formData: FormData,
): Promise<MemberCommunicationActionState> {
  const requestId = valueFrom(formData, "requestId");
  const decision = valueFrom(formData, "decision");
  if (
    !requestId ||
    !UUID_PATTERN.test(requestId) ||
    (decision !== "accepted" && decision !== "declined")
  ) {
    return state("error", "The contact-sharing request is invalid.");
  }

  const result = await runRpc("respond_member_contact_sharing_request", {
    p_request_id: requestId,
    p_decision: decision,
  });
  if (!result.ok) {
    return state("error", result.message);
  }

  revalidateCommunicationPages();
  return state(
    "success",
    decision === "accepted"
      ? "Request accepted. Choose separately which contact fields to share."
      : "Request declined.",
  );
}

export async function setMemberContactConsentAction(
  _previousState: MemberCommunicationActionState,
  formData: FormData,
): Promise<MemberCommunicationActionState> {
  const conversationId = valueFrom(formData, "conversationId");
  const contactType = valueFrom(formData, "contactType");
  const granted = valueFrom(formData, "granted");
  if (
    !conversationId ||
    !UUID_PATTERN.test(conversationId) ||
    !contactType ||
    !CONTACT_FIELDS.has(contactType) ||
    (granted !== "true" && granted !== "false")
  ) {
    return state("error", "The contact-sharing choice is invalid.");
  }

  const result = await runRpc("set_member_contact_consent", {
    p_conversation_id: conversationId,
    p_contact_type: contactType,
    p_granted: granted === "true",
  });
  if (!result.ok) {
    return state("error", result.message);
  }

  revalidateCommunicationPages();
  return state(
    "success",
    granted === "true"
      ? `Your ${contactType} sharing consent was saved.`
      : `Your ${contactType} sharing consent was revoked.`,
  );
}

export async function markMemberNotificationReadAction(
  _previousState: MemberCommunicationActionState,
  formData: FormData,
): Promise<MemberCommunicationActionState> {
  const notificationId = valueFrom(formData, "notificationId");
  if (!notificationId || !UUID_PATTERN.test(notificationId)) {
    return state("error", "The notification reference is invalid.");
  }

  const result = await runRpc("mark_member_notification_read", {
    p_notification_id: notificationId,
  });
  if (!result.ok) {
    return state("error", result.message);
  }
  if (result.data !== true) {
    return state("error", "This notification is unavailable or has already changed.");
  }

  revalidatePath("/account/notifications");
  return state("success", "Notification marked as read.");
}

function revalidateCommunicationPages() {
  revalidatePath("/account/messages");
  revalidatePath("/account/contact-sharing");
  revalidatePath("/account/notifications");
  revalidatePath("/account/connections");
}
