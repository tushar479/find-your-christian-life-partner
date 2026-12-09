import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import { getAdminAccess } from "@/lib/admin/access";
import AdminHeader from "./_components/admin-header";

type AdminPageProps = {
  searchParams: Promise<{ signOut?: string | string[] }>;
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
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#8a6a2f]">
          Administrator
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18314f]">
          Admin Panel
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          Manage profile reviews, membership pricing, and member safety reports.
        </p>
      </header>

      <nav aria-label="Administrator sections" className="grid gap-4 sm:grid-cols-3">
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
