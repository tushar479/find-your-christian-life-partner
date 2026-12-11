import "server-only";

type Row = Record<string, unknown>;

const COUNT_MAX = BigInt("9223372036854775807");
const COUNT_PATTERN = /^(?:0|[1-9]\d*)$/;
const AMOUNT_PATTERN = /^\d{1,100}$/;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;
const DATABASE_ERROR_CODE_PATTERN = /^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/;

export type CurrencyTotal = {
  currency: string;
  amountMinor: string;
};

export type AdminDashboardAnalytics = {
  members: {
    totalRegistered: string;
    activeAccounts: string;
    activePaidMembers: string;
    pendingProfileApproval: string;
    suspendedMembers: string;
    deletionRequests: string;
    deletedAccounts: string;
    registrationsLast7Days: string;
    registrationsLast30Days: string;
  };
  memberships: {
    activePaidMemberships: string;
    expiredMemberships: string;
    expiringWithin30Days: string;
  };
  payments: {
    successfulPayments: string;
    grossSuccessfulMembershipCollections: CurrencyTotal[];
    recordedRefunds: CurrencyTotal[];
    pendingCountryMismatchReviews: string;
  };
};

function isRecord(value: unknown): value is Row {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseCount(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    value.length > 19 ||
    !COUNT_PATTERN.test(value)
  ) {
    return null;
  }
  return BigInt(value) <= COUNT_MAX ? value : null;
}

function parseTotals(value: unknown): CurrencyTotal[] | null {
  if (!Array.isArray(value)) return null;

  const currencies = new Set<string>();
  const totals: CurrencyTotal[] = [];

  for (const item of value) {
    if (!isRecord(item)) return null;
    const { currency, amount_minor: amountMinor } = item;
    if (
      typeof currency !== "string" ||
      !CURRENCY_PATTERN.test(currency) ||
      currencies.has(currency) ||
      typeof amountMinor !== "string" ||
      !AMOUNT_PATTERN.test(amountMinor)
    ) {
      return null;
    }

    currencies.add(currency);
    totals.push({ currency, amountMinor });
  }

  return totals;
}

export function parseAdminDashboardAnalytics(
  value: unknown,
): AdminDashboardAnalytics | null {
  if (!isRecord(value)) return null;
  const { members, memberships, payments } = value;
  if (!isRecord(members) || !isRecord(memberships) || !isRecord(payments)) {
    return null;
  }

  const totalRegistered = parseCount(members.total_registered);
  const activeAccounts = parseCount(members.active_accounts);
  const activePaidMembers = parseCount(members.active_paid_members);
  const pendingProfileApproval = parseCount(members.pending_profile_approval);
  const suspendedMembers = parseCount(members.suspended_members);
  const deletionRequests = parseCount(members.deletion_requests);
  const deletedAccounts = parseCount(members.deleted_accounts);
  const registrationsLast7Days = parseCount(members.registrations_last_7_days);
  const registrationsLast30Days = parseCount(members.registrations_last_30_days);
  const activePaidMemberships = parseCount(memberships.active_paid_memberships);
  const expiredMemberships = parseCount(memberships.expired_memberships);
  const expiringWithin30Days = parseCount(memberships.expiring_within_30_days);
  const successfulPayments = parseCount(payments.successful_payments);
  const grossSuccessfulMembershipCollections = parseTotals(
    payments.gross_successful_membership_collections,
  );
  const recordedRefunds = parseTotals(payments.recorded_refunds);
  const pendingCountryMismatchReviews = parseCount(
    payments.pending_country_mismatch_reviews,
  );

  if (
    totalRegistered === null ||
    activeAccounts === null ||
    activePaidMembers === null ||
    pendingProfileApproval === null ||
    suspendedMembers === null ||
    deletionRequests === null ||
    deletedAccounts === null ||
    registrationsLast7Days === null ||
    registrationsLast30Days === null ||
    activePaidMemberships === null ||
    expiredMemberships === null ||
    expiringWithin30Days === null ||
    successfulPayments === null ||
    grossSuccessfulMembershipCollections === null ||
    recordedRefunds === null ||
    pendingCountryMismatchReviews === null ||
    activePaidMembers !== activePaidMemberships
  ) {
    return null;
  }

  return {
    members: {
      totalRegistered,
      activeAccounts,
      activePaidMembers,
      pendingProfileApproval,
      suspendedMembers,
      deletionRequests,
      deletedAccounts,
      registrationsLast7Days,
      registrationsLast30Days,
    },
    memberships: {
      activePaidMemberships,
      expiredMemberships,
      expiringWithin30Days,
    },
    payments: {
      successfulPayments,
      grossSuccessfulMembershipCollections,
      recordedRefunds,
      pendingCountryMismatchReviews,
    },
  };
}

export async function loadAdminDashboardAnalytics(
  rpc: () => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<AdminDashboardAnalytics | null> {
  try {
    const { data, error } = await rpc();
    if (error !== null) {
      const code =
        isRecord(error) && typeof error.code === "string"
          ? error.code.toUpperCase()
          : "unknown";
      console.error("Admin dashboard analytics lookup failed.", {
        code: DATABASE_ERROR_CODE_PATTERN.test(code) ? code : "unknown",
      });
      return null;
    }

    const analytics = parseAdminDashboardAnalytics(data);
    if (!analytics) {
      console.error("Admin dashboard analytics returned an invalid result.");
      return null;
    }

    return analytics;
  } catch {
    console.error("Admin dashboard analytics lookup was unavailable.");
    return null;
  }
}
