import Link from "next/link";
import { connection } from "next/server";
import { requireMemberPageAccess } from "@/lib/member/page-access";
import {
  getDashboardState,
  loadOwnMembershipSummary,
} from "@/lib/member/dashboard";
import {
  loadBlockedMembers,
  loadMemberInterestList,
  type MemberInterestEntry,
} from "@/lib/member/interactions";
import MemberShell from "@/app/account/_components/member-shell";
import DiscoveryAccessMessage from "@/app/account/_components/discovery-access-message";
import { OpenConversationForm } from "@/app/account/communications/_components/forms";
import InteractionActionForm from "./interaction-action-form";
import {
  acceptMemberInterestAction,
  declineMemberInterestAction,
  unblockMemberAction,
  withdrawMemberInterestAction,
} from "../actions";

type ListView = "sent" | "received" | "connections" | "blocked";

const VIEW_DETAILS: Record<ListView, { title: string; description: string }> = {
  sent: {
    title: "Interests Sent",
    description: "Review and withdraw pending interests you sent.",
  },
  received: {
    title: "Interests Received",
    description: "Review interests sent to you. Only you can accept or decline them.",
  },
  connections: {
    title: "Accepted Connections",
    description: "These members mutually accepted an interest. You can message them while both members remain eligible.",
  },
  blocked: {
    title: "Blocked Members",
    description: "Manage members you have blocked. Unblocking does not restore withdrawn or declined interests.",
  },
};

function ActionMessage({ state }: { state: MemberInterestEntry["status"] }) {
  return <span className="text-sm capitalize text-slate-600">{state.replace(/_/g, " ")}</span>;
}

function InterestEntry({
  entry,
  view,
}: {
  entry: MemberInterestEntry;
  view: Exclude<ListView, "blocked">;
}) {
  const profileLink = `/account/discover/${encodeURIComponent(entry.profileId)}`;

  return (
    <li className="grid gap-3 rounded-xl border border-[#e7e1d6] bg-white p-4 sm:grid-cols-[1fr_auto] sm:items-center">
      <div>
        <Link className="font-semibold underline-offset-2 hover:underline" href={profileLink}>
          {entry.displayFirstName}
        </Link>
        <p className="mt-1 text-sm text-slate-600">
          <ActionMessage state={entry.status} />
          {" · "}
          <time dateTime={entry.createdAt}>
            {new Date(entry.createdAt).toISOString().slice(0, 10)}
          </time>
        </p>
      </div>
      {view === "sent" && entry.status === "pending" && (
        <InteractionActionForm
          action={withdrawMemberInterestAction}
          buttonLabel="Withdraw"
          profileId={entry.profileId}
        />
      )}
      {view === "received" && entry.status === "pending" && (
        <div className="flex flex-wrap gap-2">
          <InteractionActionForm
            action={acceptMemberInterestAction}
            buttonLabel="Accept"
            profileId={entry.profileId}
          />
          <InteractionActionForm
            action={declineMemberInterestAction}
            buttonLabel="Decline"
            profileId={entry.profileId}
          />
        </div>
      )}
      {view === "connections" && entry.status === "accepted" && (
        <OpenConversationForm profileId={entry.profileId} />
      )}
    </li>
  );
}

export default async function MemberInteractionListPage({
  view,
}: {
  view: ListView;
}) {
  await connection();
  const access = await requireMemberPageAccess();
  const details = VIEW_DETAILS[view];

  if (access.status === "unavailable") {
    return (
      <main className="mx-auto max-w-3xl px-5 py-10">
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
          We couldn&apos;t verify your member access. Refresh the page to try again.
        </p>
      </main>
    );
  }

  if (view === "blocked") {
    const result = await loadBlockedMembers(access.supabase);
    return (
      <MemberShell description={details.description} email={access.email} title={details.title}>
        {!result.ok ? (
          <DataError />
        ) : result.entries.length ? (
          <ul className="space-y-3">
            {result.entries.map((entry) => (
              <li
                className="grid gap-3 rounded-xl border border-[#e7e1d6] bg-white p-4 sm:grid-cols-[1fr_auto] sm:items-center"
                key={entry.profileId}
              >
                <div>
                  <p className="font-semibold">{entry.displayFirstName}</p>
                  <p className="mt-1 text-sm text-slate-600">
                    Blocked{" "}
                    <time dateTime={entry.blockedAt}>
                      {new Date(entry.blockedAt).toISOString().slice(0, 10)}
                    </time>
                  </p>
                </div>
                <InteractionActionForm
                  action={unblockMemberAction}
                  buttonLabel="Unblock"
                  profileId={entry.profileId}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState message="You have no blocked members." />
        )}
      </MemberShell>
    );
  }

  const membershipResult = await loadOwnMembershipSummary(access.supabase);
  if (!membershipResult.ok) {
    return (
      <MemberShell description={details.description} email={access.email} title={details.title}>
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
      <MemberShell description={details.description} email={access.email} title={details.title}>
        <DiscoveryAccessMessage state={dashboardState} />
      </MemberShell>
    );
  }

  const rpcName:
    | "list_own_sent_interests"
    | "list_own_received_interests"
    | "list_own_accepted_connections" =
    view === "sent"
      ? "list_own_sent_interests"
      : view === "received"
        ? "list_own_received_interests"
        : "list_own_accepted_connections";
  const result = await loadMemberInterestList(access.supabase, rpcName);

  return (
    <MemberShell description={details.description} email={access.email} title={details.title}>
      {!result.ok ? (
        <DataError />
      ) : result.entries.length ? (
        <ul className="space-y-3">
          {result.entries.map((entry) => (
            <InterestEntry entry={entry} key={`${entry.profileId}-${entry.createdAt}`} view={view} />
          ))}
        </ul>
      ) : (
        <EmptyState message="There are no member interactions to show yet." />
      )}
    </MemberShell>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <p className="rounded-xl border border-[#e7e1d6] bg-white p-5 text-sm text-slate-700">
      {message}
    </p>
  );
}

function DataError() {
  return (
    <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
      We couldn&apos;t load these member interactions. Refresh the page to try again.
    </p>
  );
}
