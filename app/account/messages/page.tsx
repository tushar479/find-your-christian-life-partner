import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import DiscoveryAccessMessage from "@/app/account/_components/discovery-access-message";
import MemberShell from "@/app/account/_components/member-shell";
import SecurePhotoPreview from "@/app/account/_components/secure-photo-preview";
import { requireMemberPageAccess } from "@/lib/member/page-access";
import {
  getDashboardState,
  loadOwnMembershipSummary,
} from "@/lib/member/dashboard";
import { loadMemberConversations } from "@/lib/member/communications";

export default function MemberMessagesPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Loading messages...</p>
        </main>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}

async function MessagesContent() {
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
      <MemberShell email={access.email} title="Messages">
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
      <MemberShell
        description="Private messages are available to active, approved, paid members."
        email={access.email}
        title="Messages"
      >
        <DiscoveryAccessMessage state={dashboardState} />
      </MemberShell>
    );
  }

  const result = await loadMemberConversations(access.supabase);
  if (!result.ok) {
    return (
      <MemberShell email={access.email} title="Messages">
        <DataError />
      </MemberShell>
    );
  }

  return (
    <MemberShell
      description="Message members whose interest you have explicitly accepted. Access is checked again for every message request."
      email={access.email}
      title="Messages"
    >
      {result.value.length ? (
        <ul className="space-y-4">
          {result.value.map((conversation) => (
            <li
              className="grid gap-4 rounded-2xl border border-[#e7e1d6] bg-white p-4 shadow-sm sm:grid-cols-[120px_1fr_auto] sm:items-center"
              key={conversation.conversationId}
            >
              <SecurePhotoPreview
                alt={`Approved photo of ${conversation.displayFirstName}`}
                endpoint={
                  conversation.primaryPhotoId
                    ? `/api/discovery/profiles/${encodeURIComponent(conversation.profileId)}/photos/${encodeURIComponent(conversation.primaryPhotoId)}`
                    : null
                }
                sizes="120px"
              />
              <div>
                <h2 className="text-lg font-semibold">
                  {conversation.displayFirstName}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {conversation.unreadCount > 0
                    ? `${conversation.unreadCount} unread message${conversation.unreadCount === 1 ? "" : "s"}`
                    : "No unread messages"}
                </p>
              </div>
              <Link
                className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[#18314f] px-4 py-2 text-sm font-semibold text-white"
                href={`/account/messages/${conversation.conversationId}`}
              >
                Open conversation
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-[#e7e1d6] bg-white p-5 text-sm text-slate-700">
          No conversations yet. Open an accepted connection to start messaging.
          <Link
            className="ml-1 font-semibold underline underline-offset-2"
            href="/account/connections"
          >
            View accepted connections
          </Link>
        </p>
      )}
    </MemberShell>
  );
}

function DataError() {
  return (
    <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
      Messages could not be loaded. Refresh the page to try again.
    </p>
  );
}
