import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import DiscoveryAccessMessage from "@/app/account/_components/discovery-access-message";
import MemberShell from "@/app/account/_components/member-shell";
import SecurePhotoPreview from "@/app/account/_components/secure-photo-preview";
import MessageThread from "@/app/account/communications/_components/message-thread";
import { requireMemberPageAccess } from "@/lib/member/page-access";
import {
  getDashboardState,
  loadOwnMembershipSummary,
} from "@/lib/member/dashboard";
import {
  loadMemberConversation,
  loadMemberMessages,
} from "@/lib/member/communications";

type ConversationPageProps = {
  params: Promise<{ conversationId: string }>;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function MemberConversationPage(props: ConversationPageProps) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-5 py-10">
          <p role="status">Loading conversation...</p>
        </main>
      }
    >
      <MemberConversationPageContent params={props.params} />
    </Suspense>
  );
}

async function MemberConversationPageContent({
  params,
}: ConversationPageProps) {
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

  const { conversationId } = await params;
  if (!UUID_PATTERN.test(conversationId)) {
    notFound();
  }

  const membershipResult = await loadOwnMembershipSummary(access.supabase);
  if (!membershipResult.ok) {
    return (
      <MemberShell email={access.email} title="Conversation">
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
      <MemberShell email={access.email} title="Messages">
        <DiscoveryAccessMessage state={dashboardState} />
      </MemberShell>
    );
  }

  const conversationResult = await loadMemberConversation(
    access.supabase,
    conversationId,
  );
  if (!conversationResult.ok) {
    return (
      <MemberShell email={access.email} title="Conversation">
        <DataError />
      </MemberShell>
    );
  }
  if (!conversationResult.value) {
    notFound();
  }

  const messagesResult = await loadMemberMessages(
    access.supabase,
    conversationId,
    { limit: 50 },
  );
  const sharedContactsResult = await access.supabase.rpc("get_member_shared_contacts", {
    p_conversation_id: conversationId,
  });
  const sharedContacts: unknown = sharedContactsResult.data;
  if (
    !messagesResult.ok || sharedContactsResult.error || !Array.isArray(sharedContacts) ||
    !sharedContacts.every((row: unknown) =>
      typeof row === "object" && row !== null &&
      "contact_type" in row && (row.contact_type === "email" || row.contact_type === "phone") &&
      "contact_value" in row && typeof row.contact_value === "string" &&
      row.contact_value.length > 0 && row.contact_value.length <= 320)
  ) {
    if (sharedContactsResult.error) {
      console.error("Shared contacts could not be loaded.", { code: sharedContactsResult.error.code });
    }
    return (
      <MemberShell email={access.email} title="Conversation">
        <DataError />
      </MemberShell>
    );
  }

  const conversation = conversationResult.value;
  return (
    <MemberShell
      description="Messages are private to this accepted connection. Blocking or a change in eligibility immediately disables access."
      email={access.email}
      title={`Conversation with ${conversation.displayFirstName}`}
    >
      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-2xl border border-[#e7e1d6] bg-white p-4 shadow-sm">
        <div className="w-24 shrink-0">
          <SecurePhotoPreview
            alt={`Approved photo of ${conversation.displayFirstName}`}
            endpoint={
              conversation.primaryPhotoId
                ? `/api/discovery/profiles/${encodeURIComponent(conversation.profileId)}/photos/${encodeURIComponent(conversation.primaryPhotoId)}`
                : null
            }
            sizes="96px"
          />
        </div>
        <div>
          <h2 className="font-semibold">{conversation.displayFirstName}</h2>
          <Link
            className="mt-1 inline-block text-sm font-medium underline underline-offset-2"
            href="/account/contact-sharing"
          >
            Manage contact sharing
          </Link>
        </div>
      </div>
      <section className="mb-4 rounded-2xl border border-[#e7e1d6] bg-white p-4 shadow-sm">
        <h2 className="font-semibold">You&apos;re connected!</h2>
        {sharedContacts.length === 0 ? (
          <p className="mt-2 text-sm">You can message each other. Contact details have not been shared.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {sharedContacts.map((contact: { contact_type: string; contact_value: string }) => (
              <li className="break-all text-sm" key={`${contact.contact_type}:${contact.contact_value}`}>
                <span className="font-semibold capitalize">{contact.contact_type}: </span>{contact.contact_value}
              </li>
            ))}
          </ul>
        )}
      </section>
      <MessageThread
        conversationId={conversation.conversationId}
        currentUserId={access.userId}
        initialMessages={messagesResult.value}
        initialReadMessageNumber={conversation.lastReadMessageNumber}
      />
    </MemberShell>
  );
}

function DataError() {
  return (
    <p className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm" role="alert">
      This conversation is temporarily unavailable. Refresh the page to try again.
    </p>
  );
}
