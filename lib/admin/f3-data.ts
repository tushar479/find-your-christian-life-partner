import "server-only";

import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
type Row = Record<string, unknown>;

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type AdministratorRow = {
  id: string;
  email: string;
  accountStatus: string;
  createdAt: string;
  lastSignInAt: string | null;
};
export type InvitationRow = {
  id: string;
  email: string;
  status: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  acceptedAt: string | null;
};
export type AdminHistoryRow = {
  id: string;
  eventType: string;
  actorId: string | null;
  targetId: string | null;
  invitationId: string | null;
  invitedEmail: string | null;
  reason: string | null;
  createdAt: string;
};
export type MemberRow = {
  id: string;
  accountStatus: string;
  profileStatus: string;
  firstName: string | null;
  countryCode: string | null;
  createdAt: string;
  updatedAt?: string;
  membershipStatus: string;
  membershipStartsAt: string | null;
  membershipExpiresAt: string | null;
  deletionRequested: boolean;
};
export type MemberHistoryRow = {
  id: string;
  actionType: string;
  previousStatus: string | null;
  resultingStatus: string | null;
  reason: string | null;
  actorId: string | null;
  createdAt: string;
};
export type PaymentRow = {
  id: string;
  memberId: string;
  provider: string;
  checkoutSessionId: string | null;
  paymentIntentId: string | null;
  paymentType: string;
  amountMinor: string;
  currency: string;
  status: string;
  paidAt: string | null;
  createdAt: string;
  refundedAmountMinor: string;
  refundStatuses: string[];
  disputeStatuses: string[];
  membershipStatus: string;
  quoteCountryCode: string | null;
  verifiedCountryCode: string | null;
  countryVerifiedAt: string | null;
};
export type PaymentHistoryRow = {
  id: string;
  eventType: string;
  actorKind: string;
  actorId: string | null;
  reasonCode: string | null;
  createdAt: string;
};
export type CountryMismatchRow = {
  paymentId: string;
  memberId: string;
  quoteId: string;
  quoteCountryCode: string;
  verifiedCountryCode: string;
  countryVerifiedAt: string;
  paymentReference: string | null;
  quoteAmountMinor: string;
  quoteCurrency: string;
  amountMinor: string;
  currency: string;
  paymentStatus: string;
  reviewStatus: "pending" | "additional_info_required" | "refund_recommended" | "closed";
  reviewerId: string | null;
  reviewedAt: string | null;
  reason: string | null;
};

function isRecord(value: unknown): value is Row {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function text(value: unknown): value is string {
  return typeof value === "string";
}
function nullableText(value: unknown): value is string | null {
  return value === null || text(value);
}
function id(value: unknown): value is string {
  return text(value) && UUID.test(value);
}
function nullableId(value: unknown): value is string | null {
  return value === null || id(value);
}
function timestamp(value: unknown): value is string {
  return text(value) && Number.isFinite(Date.parse(value));
}
function nullableTimestamp(value: unknown): value is string | null {
  return value === null || timestamp(value);
}
function amount(value: unknown): string | null {
  if (
    (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) ||
    (typeof value === "string" && /^\d+$/.test(value))
  ) {
    return String(value);
  }
  return null;
}
function stringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(text);
}
function parseRows<T>(
  operation: string,
  data: unknown,
  parse: (value: Row) => T | null,
): T[] | null {
  if (!Array.isArray(data)) {
    console.error("Administrator operation returned invalid data.", {
      operation,
    });
    return null;
  }
  const parsed: T[] = [];
  for (const value of data) {
    if (!isRecord(value)) {
      console.error("Administrator operation returned invalid data.", {
        operation,
      });
      return null;
    }
    const row = parse(value);
    if (!row) {
      console.error("Administrator operation returned invalid data.", {
        operation,
      });
      return null;
    }
    parsed.push(row);
  }
  return parsed;
}

function dbFailure(operation: string, code: unknown): void {
  console.error("Administrator data lookup failed.", {
    operation,
    code:
      typeof code === "string" && /^[0-9A-Z]{5}$/i.test(code)
        ? code.toUpperCase()
        : "unknown",
  });
}

async function loadRows<T>(
  supabase: SupabaseClient,
  operation: string,
  args: Record<string, unknown>,
  parse: (value: Row) => T | null,
): Promise<T[] | null> {
  try {
    const { data, error } = await supabase.rpc(operation, args);
    if (error) {
      dbFailure(operation, error.code);
      return null;
    }
    return parseRows(operation, data, parse);
  } catch {
    console.error("Administrator data lookup was unavailable.", { operation });
    return null;
  }
}

export function loadAdministrators(
  supabase: SupabaseClient,
  search: string | null,
  page: number,
) {
  return loadRows(supabase, "admin_list_administrators", {
    p_search: search,
    p_limit: 50,
    p_offset: (page - 1) * 50,
  }, (row): AdministratorRow | null =>
    id(row.admin_user_id) &&
    text(row.email) &&
    text(row.account_status) &&
    timestamp(row.created_at) &&
    nullableTimestamp(row.last_sign_in_at)
      ? {
          id: row.admin_user_id,
          email: row.email,
          accountStatus: row.account_status,
          createdAt: row.created_at,
          lastSignInAt: row.last_sign_in_at,
        }
      : null);
}

export function loadInvitations(supabase: SupabaseClient, page: number) {
  return loadRows(supabase, "list_admin_invitations", {
    p_limit: 50,
    p_offset: (page - 1) * 50,
  }, (row): InvitationRow | null =>
    id(row.invitation_id) &&
    text(row.normalized_email) &&
    text(row.invitation_status) &&
    timestamp(row.created_at) &&
    timestamp(row.expires_at) &&
    nullableTimestamp(row.revoked_at) &&
    nullableTimestamp(row.accepted_at)
      ? {
          id: row.invitation_id,
          email: row.normalized_email,
          status: row.invitation_status,
          createdAt: row.created_at,
          expiresAt: row.expires_at,
          revokedAt: row.revoked_at,
          acceptedAt: row.accepted_at,
        }
      : null);
}

export function loadAdminHistory(
  supabase: SupabaseClient,
  adminUserId: string,
  page: number,
) {
  return loadRows(supabase, "list_admin_history", {
    p_admin_user_id: adminUserId,
    p_limit: 50,
    p_offset: (page - 1) * 50,
  }, (row): AdminHistoryRow | null =>
    id(row.history_id) &&
    text(row.event_type) &&
    nullableText(row.actor_user_id) &&
    (row.actor_user_id === null || id(row.actor_user_id)) &&
    nullableText(row.target_user_id) &&
    (row.target_user_id === null || id(row.target_user_id)) &&
    nullableText(row.invitation_id) &&
    (row.invitation_id === null || id(row.invitation_id)) &&
    nullableText(row.invited_email) &&
    nullableText(row.reason) &&
    timestamp(row.created_at)
      ? {
          id: row.history_id,
          eventType: row.event_type,
          actorId: row.actor_user_id,
          targetId: row.target_user_id,
          invitationId: row.invitation_id,
          invitedEmail: row.invited_email,
          reason: row.reason,
          createdAt: row.created_at,
        }
      : null);
}

function parseMember(row: Row, detail: boolean): MemberRow | null {
  const required =
    id(row.member_user_id) &&
    text(row.account_status) &&
    (text(row.profile_status) || row.profile_status === null) &&
    nullableText(row.display_first_name) &&
    nullableText(row.country_code) &&
    timestamp(row.created_at) &&
    text(row.membership_status) &&
    nullableTimestamp(row.membership_starts_at) &&
    nullableTimestamp(row.membership_expires_at) &&
    typeof row.deletion_requested === "boolean" &&
    (!detail || timestamp(row.updated_at));
  if (!required) return null;
  return {
    id: row.member_user_id as string,
    accountStatus: row.account_status as string,
    profileStatus: (row.profile_status as string | null) ?? "none",
    firstName: row.display_first_name as string | null,
    countryCode: row.country_code as string | null,
    createdAt: row.created_at as string,
    ...(detail ? { updatedAt: row.updated_at as string } : {}),
    membershipStatus: row.membership_status as string,
    membershipStartsAt: row.membership_starts_at as string | null,
    membershipExpiresAt: row.membership_expires_at as string | null,
    deletionRequested: row.deletion_requested as boolean,
  };
}

export function loadMembers(
  supabase: SupabaseClient,
  args: {
    search: string | null;
    accountStatus: string | null;
    profileStatus: string | null;
    membershipStatus: string | null;
    page: number;
  },
) {
  return loadRows(supabase, "admin_search_members", {
    p_search: args.search,
    p_account_status: args.accountStatus,
    p_profile_status: args.profileStatus,
    p_membership_status: args.membershipStatus,
    p_page: args.page,
    p_page_size: 25,
  }, (row) => parseMember(row, false));
}

export async function loadMemberDetails(
  supabase: SupabaseClient,
  memberId: string,
): Promise<MemberRow | null> {
  const rows = await loadRows(supabase, "admin_get_member_details", {
    p_member_user_id: memberId,
  }, (row) => parseMember(row, true));
  return rows?.[0] ?? null;
}

export function loadMemberHistory(
  supabase: SupabaseClient,
  memberId: string,
  page: number,
) {
  return loadRows(supabase, "admin_get_member_history", {
    p_member_user_id: memberId,
    p_limit: 50,
    p_offset: (page - 1) * 50,
  }, (row): MemberHistoryRow | null =>
    id(row.history_id) &&
    text(row.action_type) &&
    nullableText(row.previous_account_status) &&
    nullableText(row.resulting_account_status) &&
    nullableText(row.reason) &&
    nullableId(row.actor_user_id) &&
    timestamp(row.created_at)
      ? {
          id: row.history_id,
          actionType: row.action_type,
          previousStatus: row.previous_account_status,
          resultingStatus: row.resulting_account_status,
          reason: row.reason,
          actorId: row.actor_user_id,
          createdAt: row.created_at,
        }
      : null);
}

export function loadPayments(
  supabase: SupabaseClient,
  args: Record<string, unknown>,
) {
  return loadRows(supabase, "admin_list_payments", args, (row): PaymentRow | null => {
    const amountMinor = amount(row.amount_minor);
    const refundedAmountMinor = amount(row.refunded_amount_minor);
    if (
      !id(row.payment_id) ||
      !id(row.member_user_id) ||
      !text(row.provider) ||
      !nullableText(row.checkout_session_id) ||
      !nullableText(row.payment_intent_id) ||
      !text(row.payment_type) ||
      amountMinor === null ||
      !text(row.currency) ||
      !text(row.payment_status) ||
      !nullableTimestamp(row.paid_at) ||
      !timestamp(row.created_at) ||
      refundedAmountMinor === null ||
      !stringArray(row.refund_statuses) ||
      !stringArray(row.dispute_statuses) ||
      !text(row.membership_status) ||
      !nullableText(row.quote_country_code) ||
      !nullableText(row.verified_country_code) ||
      !nullableTimestamp(row.country_verified_at)
    ) return null;
    return {
      id: row.payment_id,
      memberId: row.member_user_id,
      provider: row.provider,
      checkoutSessionId: row.checkout_session_id,
      paymentIntentId: row.payment_intent_id,
      paymentType: row.payment_type,
      amountMinor,
      currency: row.currency,
      status: row.payment_status,
      paidAt: row.paid_at,
      createdAt: row.created_at,
      refundedAmountMinor,
      refundStatuses: row.refund_statuses,
      disputeStatuses: row.dispute_statuses,
      membershipStatus: row.membership_status,
      quoteCountryCode: row.quote_country_code,
      verifiedCountryCode: row.verified_country_code,
      countryVerifiedAt: row.country_verified_at,
    };
  });
}

export function loadPaymentHistory(
  supabase: SupabaseClient,
  paymentId: string,
  page: number,
) {
  return loadRows(supabase, "admin_get_payment_history", {
    p_payment_id: paymentId,
    p_limit: 50,
    p_offset: (page - 1) * 50,
  }, (row): PaymentHistoryRow | null =>
    id(row.event_id) &&
    text(row.event_type) &&
    text(row.actor_kind) &&
    nullableId(row.actor_user_id) &&
    nullableText(row.reason_code) &&
    timestamp(row.created_at)
      ? {
          id: row.event_id,
          eventType: row.event_type,
          actorKind: row.actor_kind,
          actorId: row.actor_user_id,
          reasonCode: row.reason_code,
          createdAt: row.created_at,
        }
      : null);
}

const REVIEW_STATUSES = [
  "pending",
  "additional_info_required",
  "refund_recommended",
  "closed",
] as const;

export function loadCountryMismatchReviews(
  supabase: SupabaseClient,
  status: string | null,
  page: number,
) {
  return loadRows(supabase, "admin_list_country_mismatch_reviews", {
    p_review_status: status,
    p_page: page,
    p_page_size: 25,
  }, (row): CountryMismatchRow | null => {
    const quoteAmountMinor = amount(row.quote_amount_minor);
    const amountMinor = amount(row.amount_minor);
    if (
      !id(row.payment_id) ||
      !id(row.member_user_id) ||
      !id(row.membership_price_quote_id) ||
      !text(row.quote_country_code) ||
      !text(row.verified_country_code) ||
      !timestamp(row.country_verified_at) ||
      !nullableText(row.provider_payment_reference) ||
      quoteAmountMinor === null ||
      !text(row.quote_currency) ||
      amountMinor === null ||
      !text(row.currency) ||
      !text(row.payment_status) ||
      !REVIEW_STATUSES.includes(row.review_status as typeof REVIEW_STATUSES[number]) ||
      !nullableText(row.reviewer_user_id) ||
      (row.reviewer_user_id !== null && !id(row.reviewer_user_id)) ||
      !nullableTimestamp(row.reviewed_at) ||
      !nullableText(row.reason)
    ) return null;
    return {
      paymentId: row.payment_id,
      memberId: row.member_user_id,
      quoteId: row.membership_price_quote_id,
      quoteCountryCode: row.quote_country_code,
      verifiedCountryCode: row.verified_country_code,
      countryVerifiedAt: row.country_verified_at,
      paymentReference: row.provider_payment_reference,
      quoteAmountMinor,
      quoteCurrency: row.quote_currency,
      amountMinor,
      currency: row.currency,
      paymentStatus: row.payment_status,
      reviewStatus: row.review_status as CountryMismatchRow["reviewStatus"],
      reviewerId: row.reviewer_user_id,
      reviewedAt: row.reviewed_at,
      reason: row.reason,
    };
  });
}
