import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import { getAdminAccess } from "@/lib/admin/access";
import {
  AdminAnalyticsDashboard,
  AdminAnalyticsLoading,
} from "./_components/admin-analytics";
import AdminHeader from "./_components/admin-header";

type AdminPageProps = {
  searchParams: Promise<{ signOut?: string | string[]; access?: string | string[] }>;
};

export default function AdminPage({ searchParams }: AdminPageProps) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
          <p role="status">Checking administrator access...</p>
        </main>
      }
    >
      <AdminPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminPageContent({ searchParams }: AdminPageProps) {
  await connection();
  const access = await getAdminAccess();

  if (access.status === "unauthenticated") {
    redirect("/login");
  }
  if (access.status === "email-unconfirmed") {
    redirect("/account");
  }
  if (access.status === "forbidden") {
    notFound();
  }
  if (access.status !== "authorized") {
    return (
      <OnboardingDataMessage
        message="Administrator access could not be verified. Refresh the page to try again."
        retryHref="/admin"
        title="Administrator panel temporarily unavailable"
      />
    );
  }

  const signOutFailed = (await searchParams).signOut === "failed";
  const accessUnavailable = (await searchParams).access === "unavailable";

  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <AdminHeader />
      {signOutFailed && (
        <p
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
          role="alert"
        >
          Sign out could not be completed. Please try again.
        </p>
      )}
      {accessUnavailable && (
        <p
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
          role="alert"
        >
          Administrator access could not be verified. Refresh the page to try again.
        </p>
      )}
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#8a6a2f]">
          Administrator
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18314f]">
          Admin Panel
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          Manage administrator access, members, payments, integrations, reviews,
          pricing, and reports.
        </p>
      </header>

      <Suspense fallback={<AdminAnalyticsLoading />}>
        <AdminAnalyticsDashboard supabase={access.supabase} />
      </Suspense>

      <nav aria-label="Administrator sections" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link
          className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm hover:border-[#18314f]"
          href="/admin/users"
        >
          <h2 className="text-lg font-semibold text-[#18314f]">
            Administrator access
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Search administrators, invitations, and access history.
          </p>
        </Link>
        <Link
          className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm hover:border-[#18314f]"
          href="/admin/members"
        >
          <h2 className="text-lg font-semibold text-[#18314f]">Members</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Search member account, profile, and membership status.
          </p>
        </Link>
        <Link
          className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm hover:border-[#18314f]"
          href="/admin/payments"
        >
          <h2 className="text-lg font-semibold text-[#18314f]">Payments</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Review payment records and country mismatches.
          </p>
        </Link>
        <Link
          className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm hover:border-[#18314f]"
          href="/admin/settings/integrations"
        >
          <h2 className="text-lg font-semibold text-[#18314f]">Integrations</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            View non-sensitive provider configuration status.
          </p>
        </Link>
        <Link
          className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm hover:border-[#18314f]"
          href="/admin/settings/notifications"
        >
          <h2 className="text-lg font-semibold text-[#18314f]">Notifications</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Review supported in-app events and delivery limitations.
          </p>
        </Link>
        <Link
          className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm hover:border-[#18314f]"
          href="/admin/review"
        >
          <h2 className="text-lg font-semibold text-[#18314f]">
            Profile and photo approvals
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Review submitted profiles and member photo changes.
          </p>
        </Link>
        <Link
          className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm hover:border-[#18314f]"
          href="/admin/pricing"
        >
          <h2 className="text-lg font-semibold text-[#18314f]">
            Membership pricing
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Review and manage membership pricing versions.
          </p>
        </Link>
        <Link
          className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm hover:border-[#18314f]"
          href="/admin/reports"
        >
          <h2 className="text-lg font-semibold text-[#18314f]">
            Member safety reports
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Review reports submitted about member profiles.
          </p>
        </Link>
      </nav>
    </main>
  );
}
