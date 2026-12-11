import type { createClient } from "@/lib/supabase/server";
import {
  loadAdminDashboardAnalytics,
  type AdminDashboardAnalytics,
  type CurrencyTotal,
} from "@/lib/admin/analytics";
import { formatMinorAmount } from "./f3-ui";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

function Metric({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-[#e8e4dc] bg-white p-4">
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className="mt-2 text-2xl font-semibold tabular-nums text-[#18314f]">
        {value}
      </dd>
    </div>
  );
}

function CurrencyBreakdown({
  title,
  totals,
}: {
  title: string;
  totals: CurrencyTotal[];
}) {
  return (
    <div className="rounded-xl border border-[#e8e4dc] bg-white p-4">
      <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
      {totals.length === 0 ? (
        <p className="mt-2 text-sm text-slate-600">No recorded amounts.</p>
      ) : (
        <ul className="mt-2 space-y-1 text-sm text-[#18314f]">
          {totals.map(({ currency, amountMinor }) => (
            <li className="flex justify-between gap-4" key={currency}>
              <span>{currency}</span>
              <span className="tabular-nums">
                {formatMinorAmount(amountMinor, currency)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MetricGroup({
  title,
  metrics,
}: {
  title: string;
  metrics: Array<{ label: string; value: string }>;
}) {
  return (
    <section aria-label={title}>
      <h3 className="mb-3 text-lg font-semibold text-[#18314f]">{title}</h3>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map((metric) => (
          <Metric key={metric.label} {...metric} />
        ))}
      </dl>
    </section>
  );
}

function AnalyticsContent({
  analytics,
}: {
  analytics: AdminDashboardAnalytics;
}) {
  return (
    <div className="space-y-6">
      <MetricGroup
        title="Members"
        metrics={[
          { label: "Total registrations", value: analytics.members.totalRegistered },
          { label: "Active accounts", value: analytics.members.activeAccounts },
          { label: "Active paid members", value: analytics.members.activePaidMembers },
          {
            label: "Pending profile approval",
            value: analytics.members.pendingProfileApproval,
          },
          { label: "Suspended members", value: analytics.members.suspendedMembers },
          { label: "Deletion requests", value: analytics.members.deletionRequests },
          { label: "Deleted member accounts", value: analytics.members.deletedAccounts },
          {
            label: "Registrations in the last 7 days",
            value: analytics.members.registrationsLast7Days,
          },
          {
            label: "Registrations in the last 30 days",
            value: analytics.members.registrationsLast30Days,
          },
        ]}
      />
      <MetricGroup
        title="Memberships"
        metrics={[
          {
            label: "Active paid memberships",
            value: analytics.memberships.activePaidMemberships,
          },
          {
            label: "Expired memberships",
            value: analytics.memberships.expiredMemberships,
          },
          {
            label: "Expiring within 30 days",
            value: analytics.memberships.expiringWithin30Days,
          },
        ]}
      />
      <MetricGroup
        title="Payments and reviews"
        metrics={[
          {
            label: "Successful payments",
            value: analytics.payments.successfulPayments,
          },
          {
            label: "Pending country-mismatch reviews",
            value: analytics.payments.pendingCountryMismatchReviews,
          },
        ]}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <CurrencyBreakdown
          title="Gross successful membership collections"
          totals={analytics.payments.grossSuccessfulMembershipCollections}
        />
        <CurrencyBreakdown
          title="Recorded refunds"
          totals={analytics.payments.recordedRefunds}
        />
      </div>
    </div>
  );
}

export function AdminAnalyticsLoading() {
  return (
    <section
      aria-labelledby="admin-analytics-title"
      className="space-y-4 rounded-2xl border border-[#e8e4dc] bg-slate-50 p-6"
    >
      <h2
        className="text-xl font-semibold text-[#18314f]"
        id="admin-analytics-title"
      >
        Dashboard analytics
      </h2>
      <p className="text-sm text-slate-600" role="status">
        Loading aggregate analytics…
      </p>
    </section>
  );
}

export async function AdminAnalyticsDashboard({
  supabase,
}: {
  supabase: SupabaseClient;
}) {
  const analytics = await loadAdminDashboardAnalytics(() =>
    supabase.rpc("admin_get_dashboard_analytics"),
  );

  return (
    <section
      aria-labelledby="admin-analytics-heading"
      className="space-y-6 rounded-2xl border border-[#e8e4dc] bg-slate-50 p-6"
    >
      <div>
        <h2
          className="text-xl font-semibold text-[#18314f]"
          id="admin-analytics-heading"
        >
          Dashboard analytics
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Rolling UTC windows end at the time of this request. Registration totals
          include retained deleted-member accounts; administrators are excluded.
          Pending profile approvals exclude deleted accounts. Membership and
          payment metrics use recorded verified lifecycle data. Expired counts use
          the latest membership period; expiring counts require an active paid
          membership.
        </p>
      </div>
      {analytics ? (
        <AnalyticsContent analytics={analytics} />
      ) : (
        <p
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
          role="alert"
        >
          Analytics are temporarily unavailable. No zero values are shown; refresh
          the page to try again.
        </p>
      )}
    </section>
  );
}
