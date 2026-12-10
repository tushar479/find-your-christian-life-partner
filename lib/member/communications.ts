import "server-only";

import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NOTIFICATION_TYPES = new Set([
  "interest_received",
  "interest_accepted",
  "new_message",
  "contact_sharing_request",
  "contact_sharing_accepted",
]);
const CONTACT_REQUEST_STATUSES = new Set(["pending", "accepted", "declined"]);

export type MemberConversation = {
  conversationId: string;
  profileId: string;
  displayFirstName: string;
  primaryPhotoId: string | null;
  createdAt: string;
  lastMessageNumber: string;
  unreadCount: number;
};

export type MemberConversationDetail = {
  conversationId: string;
  profileId: string;
  displayFirstName: string;
  primaryPhotoId: string | null;
  lastMessageNumber: string;
  lastReadMessageNumber: string;
};

export type MemberMessage = {
  messageId: string;
  messageNumber: string;
  senderUserId: string;
  body: string;
  createdAt: string;
};

export type ContactSharingRequest = {
  requestId: string;
  conversationId: string;
  peerProfileId: string;
  peerDisplayName: string;
  direction: "incoming" | "outgoing";
  status: "pending" | "accepted" | "declined";
  createdAt: string;
  myEmailGranted: boolean;
  myPhoneGranted: boolean;
  peerEmailGranted: boolean;
  peerPhoneGranted: boolean;
};

export type MemberNotification = {
  notificationId: string;
  eventType:
    | "interest_received"
    | "interest_accepted"
    | "new_message"
    | "contact_sharing_request"
    | "contact_sharing_accepted";
  referenceId: string;
  createdAt: string;
  readAt: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function isMessageNumber(value: unknown, allowZero = false): value is string {
  return (
    typeof value === "string" &&
    (allowZero ? /^(0|[1-9][0-9]*)$/ : /^[1-9][0-9]*$/).test(value)
  );
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function isNullableTimestamp(value: unknown): value is string | null {
  return value === null || isTimestamp(value);
}

export function parseMemberConversations(
  data: unknown,
): MemberConversation[] | null {
  if (!Array.isArray(data)) {
    return null;
  }

  const conversations: MemberConversation[] = [];
  for (const row of data) {
    if (
      !isRecord(row) ||
      !isUuid(row.conversation_id) ||
      !isUuid(row.profile_id) ||
      typeof row.display_first_name !== "string" ||
      !isUuid(row.primary_photo_id) && row.primary_photo_id !== null ||
      !isTimestamp(row.created_at) ||
      !isMessageNumber(row.last_message_number, true) ||
      typeof row.unread_count !== "number" ||
      !Number.isInteger(row.unread_count) ||
      row.unread_count < 0
    ) {
      return null;
    }

    conversations.push({
      conversationId: row.conversation_id,
      profileId: row.profile_id,
      displayFirstName: row.display_first_name,
      primaryPhotoId: row.primary_photo_id,
      createdAt: row.created_at,
      lastMessageNumber: row.last_message_number,
      unreadCount: row.unread_count,
    });
  }

  return conversations;
}

export function parseMemberConversation(
  data: unknown,
): MemberConversationDetail | null {
  if (!Array.isArray(data)) {
    return null;
  }
  if (data.length === 0) {
    return null;
  }

  const row = data[0];
  if (
    !isRecord(row) ||
    !isUuid(row.conversation_id) ||
    !isUuid(row.profile_id) ||
    typeof row.display_first_name !== "string" ||
    (!isUuid(row.primary_photo_id) && row.primary_photo_id !== null) ||
    !isMessageNumber(row.last_message_number, true) ||
    !isMessageNumber(row.last_read_message_number, true)
  ) {
    return null;
  }

  return {
    conversationId: row.conversation_id,
    profileId: row.profile_id,
    displayFirstName: row.display_first_name,
    primaryPhotoId: row.primary_photo_id,
    lastMessageNumber: row.last_message_number,
    lastReadMessageNumber: row.last_read_message_number,
  };
}

export function parseMemberMessages(data: unknown): MemberMessage[] | null {
  if (!Array.isArray(data)) {
    return null;
  }

  const messages: MemberMessage[] = [];
  for (const row of data) {
    if (
      !isRecord(row) ||
      !isUuid(row.message_id) ||
      !isMessageNumber(row.message_number) ||
      !isUuid(row.sender_user_id) ||
      typeof row.body !== "string" ||
      row.body.length === 0 ||
      row.body.length > 2000 ||
      row.body.trim() !== row.body ||
      !isTimestamp(row.created_at)
    ) {
      return null;
    }

    messages.push({
      messageId: row.message_id,
      messageNumber: row.message_number,
      senderUserId: row.sender_user_id,
      body: row.body,
      createdAt: row.created_at,
    });
  }

  return messages;
}

export function parseContactSharingRequests(
  data: unknown,
): ContactSharingRequest[] | null {
  if (!Array.isArray(data)) {
    return null;
  }

  const requests: ContactSharingRequest[] = [];
  for (const row of data) {
    if (
      !isRecord(row) ||
      !isUuid(row.request_id) ||
      !isUuid(row.conversation_id) ||
      !isUuid(row.peer_profile_id) ||
      typeof row.peer_display_name !== "string" ||
      (row.direction !== "incoming" && row.direction !== "outgoing") ||
      typeof row.status !== "string" ||
      !CONTACT_REQUEST_STATUSES.has(row.status) ||
      !isTimestamp(row.created_at) ||
      typeof row.my_email_granted !== "boolean" ||
      typeof row.my_phone_granted !== "boolean" ||
      typeof row.peer_email_granted !== "boolean" ||
      typeof row.peer_phone_granted !== "boolean"
    ) {
      return null;
    }

    requests.push({
      requestId: row.request_id,
      conversationId: row.conversation_id,
      peerProfileId: row.peer_profile_id,
      peerDisplayName: row.peer_display_name,
      direction: row.direction,
      status: row.status as ContactSharingRequest["status"],
      createdAt: row.created_at,
      myEmailGranted: row.my_email_granted,
      myPhoneGranted: row.my_phone_granted,
      peerEmailGranted: row.peer_email_granted,
      peerPhoneGranted: row.peer_phone_granted,
    });
  }

  return requests;
}

export function parseMemberNotifications(data: unknown): MemberNotification[] | null {
  if (!Array.isArray(data)) {
    return null;
  }

  const notifications: MemberNotification[] = [];
  for (const row of data) {
    if (
      !isRecord(row) ||
      !isUuid(row.notification_id) ||
      typeof row.event_type !== "string" ||
      !NOTIFICATION_TYPES.has(row.event_type) ||
      !isUuid(row.reference_id) ||
      !isTimestamp(row.created_at) ||
      !isNullableTimestamp(row.read_at)
    ) {
      return null;
    }

    notifications.push({
      notificationId: row.notification_id,
      eventType: row.event_type as MemberNotification["eventType"],
      referenceId: row.reference_id,
      createdAt: row.created_at,
      readAt: row.read_at,
    });
  }

  return notifications;
}

type LoadResult<T> = { ok: true; value: T } | { ok: false };

async function loadRpc<T>(
  supabase: SupabaseClient,
  operation: string,
  args: Record<string, unknown>,
  parse: (data: unknown) => T | null,
): Promise<LoadResult<T>> {
  const { data, error } = await supabase.rpc(operation, args);
  if (error) {
    console.error("Member communication data could not be loaded.", {
      operation,
      code: error.code,
    });
    return { ok: false };
  }

  const value = parse(data);
  if (value === null) {
    console.error("Member communication RPC returned invalid data.", {
      operation,
    });
    return { ok: false };
  }

  return { ok: true, value };
}

export async function loadMemberConversations(
  supabase: SupabaseClient,
): Promise<LoadResult<MemberConversation[]>> {
  return loadRpc(
    supabase,
    "list_member_conversations",
    { p_limit: 50 },
    parseMemberConversations,
  );
}

export async function loadMemberConversation(
  supabase: SupabaseClient,
  conversationId: string,
): Promise<LoadResult<MemberConversationDetail | null>> {
  return loadRpc(
    supabase,
    "get_member_conversation",
    { p_conversation_id: conversationId },
    parseMemberConversation,
  );
}

export async function loadMemberMessages(
  supabase: SupabaseClient,
  conversationId: string,
  options: {
    beforeMessageNumber?: string | null;
    afterMessageNumber?: string | null;
    limit?: number;
  } = {},
): Promise<LoadResult<MemberMessage[]>> {
  return loadRpc(
    supabase,
    "list_member_messages",
    {
      p_conversation_id: conversationId,
      p_before_message_number: options.beforeMessageNumber ?? null,
      p_after_message_number: options.afterMessageNumber ?? null,
      p_limit: options.limit ?? 50,
    },
    parseMemberMessages,
  );
}

export async function loadContactSharingRequests(
  supabase: SupabaseClient,
): Promise<LoadResult<ContactSharingRequest[]>> {
  return loadRpc(
    supabase,
    "list_member_contact_sharing_requests",
    {},
    parseContactSharingRequests,
  );
}

export async function loadMemberNotifications(
  supabase: SupabaseClient,
): Promise<LoadResult<MemberNotification[]>> {
  return loadRpc(
    supabase,
    "list_member_notifications",
    { p_limit: 50, p_before_created_at: null, p_before_id: null },
    parseMemberNotifications,
  );
}
