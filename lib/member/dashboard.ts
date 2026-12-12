import "server-only";

import { createClient } from "@/lib/supabase/server";

const ACCOUNT_STATUSES = new Set([
  "pending",
  "active",
  "suspended",
  "deletion_requested",
  "deleted",
]);
const PROFILE_STATUSES = new Set([
  "draft",
  "incomplete",
  "payment_pending",
  "under_review",
  "changes_required",
  "approved",
  "rejected",
  "suspended",
]);
const MEMBERSHIP_STATUSES = new Set([
  "not_started",
  "active",
  "expired",
  "scheduled",
  "inactive",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isMembershipStatus(
  value: unknown,
): value is MembershipSummary["status"] {
  return (
    typeof value === "string" &&
    MEMBERSHIP_STATUSES.has(value)
  );
}

export type MemberDashboardAccess =
  | { status: "unauthenticated" }
  | { status: "email-unconfirmed"; email: string | null }
  | { status: "forbidden"; reason?: "administrator" }
  | { status: "unavailable" }
  | {
      status: "member";
      supabase: Awaited<ReturnType<typeof createClient>>;
      userId: string;
      email: string | null;
      accountStatus: string;
      profileStatus: string | null;
    };

export type MembershipSummary = {
  status: "not_started" | "active" | "expired" | "scheduled" | "inactive";
  startsAt: string | null;
  expiresAt: string | null;
  daysRemaining: number | null;
  termMonths: 12;
  renewalStatus: "manual";
  matchmakingAccess: boolean;
};

export type DashboardState =
  | "incomplete"
  | "under_review"
  | "changes_required"
  | "membership_payment_required"
  | "active"
  | "temporary_access"
  | "expired"
  | "scheduled"
  | "membership_inactive"
  | "suspended"
  | "restricted";

export async function getMemberDashboardAccess(): Promise<MemberDashboardAccess> {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError) {
    console.error("Unable to verify member dashboard session.", {
      errorName: authError.name,
    });
    return { status: "unavailable" };
  }

  if (!authData.user) {
    return { status: "unauthenticated" };
  }

  const userId = authData.user.id;
  const email = authData.user.email ?? null;
  if (!authData.user.email_confirmed_at) {
    return { status: "email-unconfirmed", email };
  }

  const [accountResult, profileResult, adminResult] = await Promise.all([
    supabase
      .from("users")
      .select("id,account_status")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("user_id,profile_status")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.rpc("is_current_user_admin"),
  ]);

  const lookupErrors = [
    ["account", accountResult.error],
    ["profile", profileResult.error],
    ["admin_check", adminResult.error],
  ] as const;
  for (const [lookup, error] of lookupErrors) {
    if (error) {
      console.error("Member dashboard eligibility lookup failed.", {
        lookup,
        code: error.code,
      });
    }
  }
  if (lookupErrors.some(([, error]) => error)) {
    return { status: "unavailable" };
  }

  if (adminResult.data === true) {
    return { status: "forbidden", reason: "administrator" };
  }
  if (!accountResult.data) {
    return { status: "forbidden" };
  }
  if (adminResult.data !== false) {
    console.error("Member dashboard eligibility lookup returned an invalid admin result.");
    return { status: "unavailable" };
  }

  const accountStatus = accountResult.data.account_status;
  const profileStatus = profileResult.data?.profile_status ?? null;
  if (
    typeof accountStatus !== "string" ||
    !ACCOUNT_STATUSES.has(accountStatus) ||
    (profileStatus !== null &&
      (typeof profileStatus !== "string" ||
        !PROFILE_STATUSES.has(profileStatus)))
  ) {
    console.error("Member dashboard eligibility lookup returned invalid status data.");
    return { status: "unavailable" };
  }

  return {
    status: "member",
    supabase,
    userId,
    email,
    accountStatus,
    profileStatus,
  };
}

export function getDashboardState(
  accountStatus: string,
  profileStatus: string | null,
  membershipStatus: MembershipSummary["status"],
  matchmakingAccess = false,
): DashboardState {
  if (accountStatus === "suspended") {
    return "suspended";
  }
  if (accountStatus === "deleted" || accountStatus === "deletion_requested") {
    return "restricted";
  }
  if (
    !profileStatus ||
    profileStatus === "draft" ||
    profileStatus === "incomplete" ||
    profileStatus === "payment_pending"
  ) {
    return "incomplete";
  }
  if (profileStatus === "under_review") {
    return "under_review";
  }
  if (profileStatus === "changes_required") {
    return "changes_required";
  }
  if (profileStatus !== "approved") {
    return "restricted";
  }
  if (
    matchmakingAccess &&
    (accountStatus === "pending" || accountStatus === "active") &&
    membershipStatus !== "active"
  ) {
    return "temporary_access";
  }
  if (accountStatus === "pending") {
    return "membership_payment_required";
  }
  if (accountStatus !== "active") {
    return "restricted";
  }
  if (membershipStatus === "active") {
    return "active";
  }
  if (membershipStatus === "expired") {
    return "expired";
  }
  if (membershipStatus === "scheduled") {
    return "scheduled";
  }
  return "membership_inactive";
}

export function canEditPartnerPreferences(
  accountStatus: string,
  profileStatus: string | null,
  membershipStatus: MembershipSummary["status"],
  matchmakingAccess = false,
) {
  return (
    (accountStatus === "pending" &&
      (profileStatus === "draft" || profileStatus === "changes_required")) ||
    ((accountStatus === "active" || accountStatus === "pending") &&
      profileStatus === "approved" &&
      (matchmakingAccess ||
        (accountStatus === "active" && membershipStatus === "active")))
  );
}

function isValidDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export async function loadOwnMembershipSummary(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<{ ok: true; value: MembershipSummary } | { ok: false }> {
  const { data, error } = await supabase.rpc("get_own_membership_summary");
  if (error) {
    console.error("Unable to load member membership summary.", {
      code: error.code,
    });
    return { ok: false };
  }

  const accessResult = await supabase.rpc("current_user_has_matchmaking_access");
  if (accessResult.error || typeof accessResult.data !== "boolean") {
    console.error("Unable to load matchmaking eligibility.", {
      code: accessResult.error?.code,
    });
    return { ok: false };
  }

  const row = Array.isArray(data) ? data[0] : null;
  if (!isRecord(row)) {
    console.error("Membership summary RPC returned an invalid result.");
    return { ok: false };
  }

  const status = row.membership_status;
  const startsAt = row.starts_at;
  const expiresAt = row.expires_at;
  const daysRemaining = row.days_remaining;
  if (
    !isMembershipStatus(status) ||
    (startsAt !== null && !isValidDate(startsAt)) ||
    (expiresAt !== null && !isValidDate(expiresAt)) ||
    (daysRemaining !== null &&
      (typeof daysRemaining !== "number" ||
        !Number.isInteger(daysRemaining) ||
        daysRemaining < 0)) ||
    row.term_months !== 12 ||
    row.renewal_status !== "manual"
  ) {
    console.error("Membership summary RPC returned invalid fields.");
    return { ok: false };
  }

  return {
    ok: true,
    value: {
      status,
      startsAt,
      expiresAt,
      daysRemaining,
      termMonths: 12,
      renewalStatus: "manual",
      matchmakingAccess: accessResult.data,
    },
  };
}
