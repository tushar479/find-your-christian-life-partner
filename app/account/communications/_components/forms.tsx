"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  INITIAL_MEMBER_COMMUNICATION_ACTION_STATE,
  type MemberCommunicationActionState,
} from "@/lib/member/communications-state";
import {
  markMemberNotificationReadAction,
  openMemberConversationAction,
  requestMemberContactSharingAction,
  respondMemberContactSharingAction,
  setMemberContactConsentAction,
} from "@/app/account/communications/actions";

function ActionMessage({ state }: { state: MemberCommunicationActionState }) {
  if (!state.message) {
    return null;
  }
  return (
    <p
      aria-live="polite"
      className={
        state.status === "error" ? "text-sm text-red-700" : "text-sm text-slate-600"
      }
      role={state.status === "error" ? "alert" : "status"}
    >
      {state.message}
    </p>
  );
}

export function OpenConversationForm({ profileId }: { profileId: string }) {
  const [state, action, pending] = useActionState(
    openMemberConversationAction,
    INITIAL_MEMBER_COMMUNICATION_ACTION_STATE,
  );

  return (
    <form action={action} className="space-y-2">
      <input name="profileId" type="hidden" value={profileId} />
      {state.status === "success" && state.conversationId ? (
        <Link
          className="inline-flex min-h-10 items-center rounded-lg bg-[#18314f] px-4 py-2 text-sm font-semibold text-white"
          href={`/account/messages/${state.conversationId}`}
        >
          Open messages
        </Link>
      ) : (
        <button
          className="min-h-10 rounded-lg bg-[#18314f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? "Opening..." : "Message"}
        </button>
      )}
      <ActionMessage state={state} />
    </form>
  );
}

export function ContactSharingRequestForm({
  profileId,
}: {
  profileId: string;
}) {
  const [state, action, pending] = useActionState(
    requestMemberContactSharingAction,
    INITIAL_MEMBER_COMMUNICATION_ACTION_STATE,
  );

  return (
    <form action={action} className="space-y-2">
      <input name="profileId" type="hidden" value={profileId} />
      <button
        className="min-h-10 rounded-lg border border-[#18314f] px-4 py-2 text-sm font-semibold text-[#18314f] disabled:opacity-60"
        disabled={pending || state.status === "success"}
        type="submit"
      >
        {pending
          ? "Sending..."
          : state.status === "success"
            ? "Request sent"
            : "Request contact sharing"}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}

export function ContactSharingDecisionForms({
  requestId,
}: {
  requestId: string;
}) {
  const [state, action, pending] = useActionState(
    respondMemberContactSharingAction,
    INITIAL_MEMBER_COMMUNICATION_ACTION_STATE,
  );

  return (
    <div className="space-y-2">
      <form action={action} className="flex flex-wrap gap-2">
        <input name="requestId" type="hidden" value={requestId} />
        <button
          className="min-h-10 rounded-lg bg-[#18314f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          disabled={pending}
          name="decision"
          type="submit"
          value="accepted"
        >
          Accept request
        </button>
        <button
          className="min-h-10 rounded-lg border border-slate-400 px-4 py-2 text-sm font-semibold disabled:opacity-60"
          disabled={pending}
          name="decision"
          type="submit"
          value="declined"
        >
          Decline
        </button>
      </form>
      <ActionMessage state={state} />
    </div>
  );
}

export function ContactConsentForm({
  conversationId,
  contactType,
  granted,
}: {
  conversationId: string;
  contactType: "email" | "phone";
  granted: boolean;
}) {
  const [state, action, pending] = useActionState(
    setMemberContactConsentAction,
    INITIAL_MEMBER_COMMUNICATION_ACTION_STATE,
  );

  return (
    <div className="space-y-2">
      <form action={action}>
        <input name="conversationId" type="hidden" value={conversationId} />
        <input name="contactType" type="hidden" value={contactType} />
        <input name="granted" type="hidden" value={granted ? "false" : "true"} />
        <button
          className="min-h-10 rounded-lg border border-[#18314f] px-4 py-2 text-sm font-semibold text-[#18314f] disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending
            ? "Saving..."
            : granted
              ? `Revoke ${contactType} sharing`
              : `Share my ${contactType}`}
        </button>
      </form>
      <ActionMessage state={state} />
    </div>
  );
}

export function NotificationReadForm({
  notificationId,
}: {
  notificationId: string;
}) {
  const [state, action, pending] = useActionState(
    markMemberNotificationReadAction,
    INITIAL_MEMBER_COMMUNICATION_ACTION_STATE,
  );

  return (
    <div className="space-y-2">
      <form action={action}>
        <input name="notificationId" type="hidden" value={notificationId} />
        <button
          className="min-h-9 rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold disabled:opacity-60"
          disabled={pending || state.status === "success"}
          type="submit"
        >
          {pending ? "Updating..." : "Mark as read"}
        </button>
      </form>
      <ActionMessage state={state} />
    </div>
  );
}
