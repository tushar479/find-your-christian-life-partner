import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import MemberShell from "@/app/account/_components/member-shell";
import { requireMemberPageAccess } from "@/lib/member/page-access";
import { loadOwnMembershipSummary } from "@/lib/member/dashboard";
import { loadMatchmakingSettings } from "@/lib/member/matchmaking-settings";

export default function MemberMembershipPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Loading your membership...</p>
        </main>
      }
    >
      <MemberMembershipPageContent />
    </Suspense>
  );
}

async function MemberMembershipPageContent() {
  await connection();
  const access = await requireMemberPageAccess();

  if (access.status === "unavailable") {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t verify your membership. Refresh the page to try again.
        </p>
      </main>
    );
  }

  const result = await loadOwnMembershipSummary(access.supabase);
  if (!result.ok) {
    return (
      <MemberShell email={access.email} title="Membership">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          Membership details are temporarily unavailable. Refresh the page to
          try again.
        </p>
      </MemberShell>
    );
  }

  const membership = result.value;
  const settings = await loadMatchmakingSettings(access.supabase);
  if (!settings) {
    return (
      <MemberShell email={access.email} title="Membership">
        <p role="alert">Payment availability could not be verified. Please try again.</p>
      </MemberShell>
    );
  }
  const checkoutAvailable =
    settings.paymentsEnabled &&
    access.accountStatus === "pending" &&
    access.profileStatus === "approved" &&
    membership.status === "not_started";

  return (
    <MemberShell
      description="Your membership period and renewal status. Payment details remain in the secure checkout flow."
      email={access.email}
      title="Membership"
    >
      <section className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:p-7">
        {!settings.paymentsEnabled && (
          <p className="mb-4 rounded-lg bg-[#fbf8f0] p-4 text-sm">
            Membership payments are temporarily unavailable. Please check back later.
          </p>
        )}
        {membership.matchmakingAccess && membership.status !== "active" && (
          <p className="mb-4 rounded-lg bg-[#fbf8f0] p-4 text-sm">
            You have temporary matchmaking access without a paid membership.
          </p>
        )}
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#92713a]">
          Membership status
        </p>
        <h2 className="mt-2 font-serif text-2xl font-semibold capitalize">
          {membership.status.replace(/_/g, " ")}
        </h2>
        <dl className="mt-6 grid gap-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Term</dt>
            <dd className="mt-1 font-semibold">{membership.termMonths} months</dd>
          </div>
          <div>
            <dt className="text-slate-500">Renewal</dt>
            <dd className="mt-1 font-semibold">Manual; no auto-renewal</dd>
          </div>
          <div>
            <dt className="text-slate-500">Starts</dt>
            <dd className="mt-1 font-semibold">
              {membership.startsAt
                ? formatDate(membership.startsAt)
                : "Not started"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Expires</dt>
            <dd className="mt-1 font-semibold">
              {membership.expiresAt
                ? formatDate(membership.expiresAt)
                : "Not started"}
            </dd>
          </div>
          {membership.status === "active" &&
            membership.daysRemaining !== null && (
              <div>
                <dt className="text-slate-500">Remaining</dt>
                <dd className="mt-1 font-semibold">
                  {membership.daysRemaining}{" "}
                  {membership.daysRemaining === 1 ? "day" : "days"}
                </dd>
              </div>
            )}
        </dl>
        {membership.status === "expired" && (
          <p className="mt-6 rounded-xl border border-[#d9c9a7] bg-[#fbf8f0] p-4 text-sm leading-6 text-[#18314f]">
            Renewal is required to restore member discovery. Renewal checkout
            is not available in this phase.
          </p>
        )}
        {checkoutAvailable && (
          <Link
            className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#18314f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#244466] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
            href="/membership/checkout"
          >
            Continue to membership checkout
          </Link>
        )}
        {settings.paymentsEnabled && membership.status === "not_started" && !checkoutAvailable && (
          <p className="mt-6 text-sm leading-6 text-slate-600">
            Membership checkout is available after your profile is approved.
          </p>
        )}
      </section>
    </MemberShell>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(value));
}
