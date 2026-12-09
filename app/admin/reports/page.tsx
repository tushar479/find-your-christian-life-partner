import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import { getAdminAccess } from "@/lib/admin/access";
import AdminHeader from "@/app/admin/_components/admin-header";
import {
  loadAdminMemberReports,
  type AdminMemberReport,
} from "@/lib/admin/member-reports";
import ReportControls from "./_components/report-controls";

type AdminReportsPageProps = {
  searchParams: Promise<{ status?: string }>;
};

export default function AdminReportsPage(props: AdminReportsPageProps) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-5xl px-4 py-8">
          <p role="status">Checking administrator access and loading reports...</p>
        </main>
      }
    >
      <AdminReportsContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function AdminReportsContent({ searchParams }: AdminReportsPageProps) {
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
        retryHref="/admin/reports"
        title="Reports temporarily unavailable"
      />
    );
  }

  const requestedStatus = (await searchParams).status;
  const status: AdminMemberReport["status"] =
    requestedStatus === "reviewed" || requestedStatus === "closed"
      ? requestedStatus
      : "pending";
  const result = await loadAdminMemberReports(access.supabase, status);
  if (!result.ok) {
    return (
      <OnboardingDataMessage
        message="The report queue could not be loaded. Refresh the page to try again."
        retryHref="/admin/reports"
        title="Reports temporarily unavailable"
      />
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <AdminHeader />
      <header className="rounded-2xl border border-[#e8e4dc] bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[#8a6a2f]">
          Administrator
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18314f]">
          Member safety reports
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          Report details are private and available only in this administrator queue.
          Reviewing reports does not automatically suspend an account.
        </p>
        <nav aria-label="Report status filter" className="mt-4 flex flex-wrap gap-3 text-sm">
          {(["pending", "reviewed", "closed"] as const).map((filter) => (
            <Link
              aria-current={status === filter ? "page" : undefined}
              className="font-semibold underline underline-offset-4"
              href={`/admin/reports?status=${filter}`}
              key={filter}
            >
              {filter[0].toUpperCase() + filter.slice(1)}
            </Link>
          ))}
          <Link className="font-semibold underline underline-offset-4" href="/admin/review">
            Profile review
          </Link>
        </nav>
      </header>

      {result.reports.length ? (
        <ul className="space-y-4">
          {result.reports.map((report) => (
            <li
              className="space-y-4 rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-sm"
              key={report.reportId}
            >
              <article className="space-y-3">
                <header className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-xl font-semibold text-[#18314f]">
                    {report.reportedDisplayName}
                  </h2>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium capitalize">
                    {report.status}
                  </span>
                </header>
                <p className="text-sm text-slate-600">
                  {report.category.replace(/_/g, " ")} ·{" "}
                  <time dateTime={report.createdAt}>
                    {new Date(report.createdAt).toISOString().slice(0, 10)}
                  </time>
                </p>
                <p className="whitespace-pre-wrap break-words rounded-lg bg-[#f8f6f1] p-4 text-sm leading-6 text-slate-800">
                  {report.description}
                </p>
                {report.internalNotes && (
                  <p className="whitespace-pre-wrap break-words text-sm text-slate-600">
                    Internal notes: {report.internalNotes}
                  </p>
                )}
              </article>
              <ReportControls reportId={report.reportId} status={report.status} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-[#e8e4dc] bg-white p-5 text-sm text-slate-700">
          No {status} reports are currently in the queue.
        </p>
      )}
    </main>
  );
}
