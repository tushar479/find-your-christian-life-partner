import { Suspense } from "react";
import { connection } from "next/server";
import DiscoveryAccessMessage from "@/app/account/_components/discovery-access-message";
import MemberShell from "@/app/account/_components/member-shell";
import {
  ContactConsentForm,
  ContactSharingDecisionForms,
  ContactSharingRequestForm,
} from "@/app/account/communications/_components/forms";
import SharedContactDisclosure from "@/app/account/communications/_components/shared-contact-disclosure";
import { requireMemberPageAccess } from "@/lib/member/page-access";
import {
  getDashboardState,
  loadOwnMembershipSummary,
} from "@/lib/member/dashboard";
import {
  loadContactSharingRequests,
} from "@/lib/member/communications";
import { loadMemberInterestList } from "@/lib/member/interactions";

export default function MemberContactSharingPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Loading contact sharing...</p>
        </main>
      }
    >
      <MemberContactSharingPageContent />
    </Suspense>
  );
}

async function MemberContactSharingPageContent() {
  await connection();
  const access = await requireMemberPageAccess();
  if (access.status === "unavailable") {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t verify your member access. Refresh the page to try again.
        </p>
      </main>
    );
  }

  const membershipResult = await loadOwnMembershipSummary(access.supabase);
  if (!membershipResult.ok) {
    return (
      <MemberShell email={access.email} title="Contact Sharing">
        <DataError />
      </MemberShell>
    );
  }
  const dashboardState = getDashboardState(
    access.accountStatus,
    access.profileStatus,
    membershipResult.value.status,
    membershipResult.value.matchmakingAccess,
  );
  if (dashboardState !== "active" && dashboardState !== "temporary_access") {
    return (
      <MemberShell email={access.email} title="Contact Sharing">
        <DiscoveryAccessMessage state={dashboardState} />
      </MemberShell>
    );
  }

  const [requestsResult, connectionsResult] = await Promise.all([
    loadContactSharingRequests(access.supabase),
    loadMemberInterestList(access.supabase, "list_own_accepted_connections"),
  ]);
  if (!requestsResult.ok || !connectionsResult.ok) {
    return (
      <MemberShell email={access.email} title="Contact Sharing">
        <DataError />
      </MemberShell>
    );
  }

  const requests = requestsResult.value;
  const activeProfileIds = new Set(
    requests
      .filter(
        (request) =>
          request.status === "pending" || request.status === "accepted",
      )
      .map((request) => request.peerProfileId),
  );

  return (
    <MemberShell
      description="Manage separate contact-sharing requests and your automatic sharing choices."
      email={access.email}
      title="Contact Sharing"
    >
      <p className="mb-6 rounded-xl border border-[#d6e3ec] bg-white p-4 text-sm leading-6 text-slate-700">
        Your selected automatic contact fields are shared with eligible accepted
        connections. Manage those choices in account settings. The separate
        requests and permissions below continue to apply independently.
      </p>

      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-semibold">Requests and consent</h2>
        {requests.length ? (
          <ul className="space-y-4">
            {requests.map((request) => (
              <li
                className="space-y-4 rounded-2xl border border-[#e7e1d6] bg-white p-5 shadow-sm"
                key={request.requestId}
              >
                <header className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-lg font-semibold">
                    {request.peerDisplayName}
                  </h3>
                  <p className="text-sm capitalize text-slate-600">
                    {request.direction} request · {request.status}
                  </p>
                </header>
                {request.status === "pending" &&
                  request.direction === "incoming" && (
                    <ContactSharingDecisionForms requestId={request.requestId} />
                  )}
                {request.status === "pending" &&
                  request.direction === "outgoing" && (
                    <p className="text-sm text-slate-600">
                      Waiting for the other member to respond.
                    </p>
                  )}
                {request.status === "accepted" && (
                  <>
                    <p className="text-sm text-slate-600">
                      The request is accepted. Choose separately which of your
                      verified contact fields, if any, to share.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg bg-[#f8f6f1] p-3">
                        <p className="mb-2 text-sm font-semibold">Your email</p>
                        <ContactConsentForm
                          contactType="email"
                          conversationId={request.conversationId}
                          granted={request.myEmailGranted}
                        />
                      </div>
                      <div className="rounded-lg bg-[#f8f6f1] p-3">
                        <p className="mb-2 text-sm font-semibold">
                          Your verified phone
                        </p>
                        <ContactConsentForm
                          contactType="phone"
                          conversationId={request.conversationId}
                          granted={request.myPhoneGranted}
                        />
                      </div>
                    </div>
                    <p className="text-sm text-slate-600">
                      The other member has authorized:{" "}
                      {[
                        request.peerEmailGranted ? "email" : null,
                        request.peerPhoneGranted ? "verified phone" : null,
                      ]
                        .filter(Boolean)
                        .join(", ") || "no contact fields"}
                      .
                    </p>
                    <SharedContactDisclosure
                      conversationId={request.conversationId}
                    />
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-[#e7e1d6] bg-white p-5 text-sm text-slate-700">
            There are no contact-sharing requests yet.
          </p>
        )}
      </section>

      <section className="mt-8 space-y-4">
        <h2 className="font-serif text-2xl font-semibold">Accepted connections</h2>
        {connectionsResult.entries.length ? (
          <ul className="space-y-3">
            {connectionsResult.entries.map((connectionEntry) => {
              const hasActiveRequest = activeProfileIds.has(
                connectionEntry.profileId,
              );
              return (
                <li
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e7e1d6] bg-white p-4"
                  key={connectionEntry.profileId}
                >
                  <div>
                    <p className="font-semibold">
                      {connectionEntry.displayFirstName}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      {hasActiveRequest
                        ? "A request is already pending or accepted."
                        : "No active contact-sharing request."}
                    </p>
                  </div>
                  {!hasActiveRequest && (
                    <ContactSharingRequestForm
                      profileId={connectionEntry.profileId}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-xl border border-[#e7e1d6] bg-white p-5 text-sm text-slate-700">
            Contact sharing is available after an interest is accepted.
          </p>
        )}
      </section>
    </MemberShell>
  );
}

function DataError() {
  return (
    <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
      Contact-sharing information could not be loaded. Refresh the page to try again.
    </p>
  );
}
