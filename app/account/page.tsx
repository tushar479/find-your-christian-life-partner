import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import LogoutButton from "@/app/account/logout-button";
import MemberShell from "@/app/account/_components/member-shell";
import {
  getDashboardState,
  getMemberDashboardAccess,
  loadOwnMembershipSummary,
} from "@/lib/member/dashboard";
import { getResumeDestination } from "@/lib/onboarding/data";

type AccountPageProps = {
  searchParams: Promise<{ emailConfirmed?: string | string[] }>;
};

export default function AccountPage({ searchParams }: AccountPageProps) {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center px-6 py-12"
        >
          <p role="status">Loading your member dashboard...</p>
        </main>
      }
    >
      <AccountPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AccountPageContent({ searchParams }: AccountPageProps) {
  await connection();
  const access = await getMemberDashboardAccess();

  if (access.status === "unauthenticated") {
    redirect("/login");
  }
  if (
    access.status === "forbidden" &&
    access.reason === "administrator"
  ) {
    redirect("/admin");
  }
  if (access.status === "email-unconfirmed") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-6 py-12">
        <h1 className="font-serif text-3xl font-semibold text-[#18314f]">
          Confirm your email
        </h1>
        <p className="mt-4 leading-7 text-slate-600">
          Confirm the email address on your account before opening the member
          dashboard.
        </p>
        {access.email && (
          <p className="mt-2 break-all text-sm text-slate-500">{access.email}</p>
        )}
        <div className="mt-6">
          <LogoutButton />
        </div>
      </main>
    );
  }
  if (access.status === "forbidden") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-6 py-12">
        <h1 className="font-serif text-3xl font-semibold text-[#18314f]">
          Member dashboard unavailable
        </h1>
        <p className="mt-4 leading-7 text-slate-600">
          This dashboard is available to member accounts.
        </p>
        <div className="mt-6">
          <LogoutButton />
        </div>
      </main>
    );
  }
  if (access.status === "unavailable") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-6 py-12">
        <h1 className="font-serif text-3xl font-semibold text-[#18314f]">
          Your dashboard is temporarily unavailable
        </h1>
        <p className="mt-4 leading-7 text-slate-600">
          We couldn&apos;t verify your member status. Refresh the page to try
          again.
        </p>
      </main>
    );
  }

  const membershipResult = await loadOwnMembershipSummary(access.supabase);
  if (!membershipResult.ok) {
    return (
      <MemberShell email={access.email} title="Overview">
        <p
          className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm leading-6 text-amber-950"
          role="alert"
        >
          We couldn&apos;t load your membership status. Your discovery access
          remains protected; refresh the page to try again.
        </p>
      </MemberShell>
    );
  }

  const membership = membershipResult.value;
  const state = getDashboardState(
    access.accountStatus,
    access.profileStatus,
    membership.status,
    membership.matchmakingAccess,
  );
  const params = await searchParams;
  const emailConfirmed = params.emailConfirmed === "1";
  let resumeHref: string | null = null;
  let resumeUnavailable = false;
  if (state === "incomplete") {
    const resume = await getResumeDestination(access.supabase, access.userId);
    if (resume.ok) {
      resumeHref = resume.values;
    } else {
      resumeUnavailable = true;
    }
  }

  const stateContent: Record<
    typeof state,
    { title: string; description: string; href?: string; link?: string }
  > = {
    incomplete: {
      title: "Complete your profile",
      description:
        "Finish the required profile sections before submitting your profile for review.",
      href: resumeHref ?? undefined,
      link: resumeHref ? "Continue profile setup" : undefined,
    },
    under_review: {
      title: "Your profile is under review",
      description:
        "Your submitted profile is being reviewed. Discovery will become available after approval and membership activation.",
      href: "/onboarding/review",
      link: "View submission status",
    },
    changes_required: {
      title: "Profile updates are required",
      description:
        "Review the administrator feedback and update the requested sections before resubmitting.",
      href: "/onboarding/review",
      link: "Review requested changes",
    },
    membership_payment_required: {
      title: "Membership payment is required",
      description:
        "Your profile is approved. Complete the annual membership checkout to activate discovery access.",
      href: "/account/membership",
      link: "View membership",
    },
    active: {
      title: "Your membership is active",
      description:
        "Your approved profile is eligible for member discovery while your paid membership remains active.",
      href: "/account/discover",
      link: "Search profiles",
    },
    temporary_access: {
      title: "Temporary matchmaking access",
      description:
        "You can temporarily use matchmaking features without an active paid membership.",
      href: "/account/discover",
      link: "Search profiles",
    },
    expired: {
      title: "Membership renewal is required",
      description:
        "Your annual membership has expired. Profile discovery is unavailable until an eligible membership is active.",
    },
    scheduled: {
      title: "Your membership period is scheduled",
      description:
        "Your next membership period has not started yet. Discovery access remains based on the current active entitlement.",
    },
    membership_inactive: {
      title: "Membership is not active",
      description:
        "Member discovery is unavailable because there is no currently active paid membership.",
      href: "/membership",
      link: "Membership information",
    },
    suspended: {
      title: "Your account is suspended",
      description:
        "Member discovery and profile changes are unavailable while the account is suspended.",
    },
    restricted: {
      title: "Account access is restricted",
      description:
        "Some member dashboard features are unavailable for this account status.",
    },
  };
  const currentState = stateContent[state];

  return (
    <MemberShell
      description="Your profile, membership, and member-only features in one place."
      email={access.email}
      title="Overview"
    >
      {emailConfirmed && (
        <p
          className="mb-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-950"
          role="status"
        >
          Your email address has been verified successfully.
        </p>
      )}
      <section
        aria-labelledby="member-status-heading"
        className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:p-7"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#92713a]">
          Account status
        </p>
        <h2
          className="mt-2 font-serif text-2xl font-semibold"
          id="member-status-heading"
        >
          {currentState.title}
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
          {currentState.description}
        </p>
        {currentState.href && currentState.link && (
          <Link
            className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-[#18314f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#244466] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
            href={currentState.href}
          >
            {currentState.link}
          </Link>
        )}
        {state === "expired" && (
          <p className="mt-5 rounded-lg bg-[#fbf8f0] p-4 text-sm leading-6 text-slate-700">
            Renewal options are not available in this phase. No automatic
            renewal is enabled.
          </p>
        )}
        {state === "incomplete" && resumeUnavailable && (
          <p className="mt-5 text-sm text-amber-800" role="status">
            We couldn&apos;t find the next profile step. Refresh and try again.
          </p>
        )}
      </section>

      <section
        aria-labelledby="membership-overview-heading"
        className="mt-5 rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm sm:p-7"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#92713a]">
              Membership
            </p>
            <h2
              className="mt-2 font-serif text-2xl font-semibold"
              id="membership-overview-heading"
            >
              Annual membership
            </h2>
          </div>
          <span className="rounded-full bg-[#f8f6f1] px-3 py-1 text-sm font-semibold capitalize">
            {membership.status.replaceAll("_", " ")}
          </span>
        </div>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Term</dt>
            <dd className="mt-1 font-semibold">{membership.termMonths} months</dd>
          </div>
          <div>
            <dt className="text-slate-500">Expires</dt>
            <dd className="mt-1 font-semibold">
              {membership.expiresAt
                ? new Intl.DateTimeFormat("en", {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  }).format(new Date(membership.expiresAt))
                : "Not started"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Renewal</dt>
            <dd className="mt-1 font-semibold">Manual; no auto-renewal</dd>
          </div>
        </dl>
        <Link
          className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold text-[#18314f] underline underline-offset-4"
          href="/account/membership"
        >
          View membership details
        </Link>
      </section>

      <section className="mt-5 grid gap-4 sm:grid-cols-2">
        <article className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm">
          <h2 className="font-serif text-xl font-semibold">My profile</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            View your private profile information and profile review status.
          </p>
          <Link
            className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
            href="/account/profile"
          >
            View my profile
          </Link>
        </article>
        <article className="rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm">
          <h2 className="font-serif text-xl font-semibold">
            Member interactions
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Send and manage interests, review accepted connections, block
            members, and report profiles from your dashboard. Favorites,
            messaging, and notifications are coming in later phases.
          </p>
        </article>
      </section>
    </MemberShell>
  );
}
