"use client";

import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import {
  INITIAL_MEMBER_COMMUNICATION_ACTION_STATE,
  type MemberCommunicationActionState,
} from "@/lib/member/communications-state";
import {
  markMemberConversationReadAction,
  sendMemberMessageAction,
} from "@/app/account/communications/actions";
import type { MemberMessage } from "@/lib/member/communications";

const POLL_INTERVAL_MS = 5000;
const MESSAGE_PAGE_SIZE = 50;

function messageFromJson(value: unknown): MemberMessage | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.message_id !== "string" ||
    typeof row.message_number !== "string" ||
    !/^[1-9][0-9]*$/.test(row.message_number) ||
    typeof row.sender_user_id !== "string" ||
    typeof row.body !== "string" ||
    row.body.length === 0 ||
    row.body.length > 2000 ||
    typeof row.created_at !== "string" ||
    !Number.isFinite(Date.parse(row.created_at))
  ) {
    return null;
  }
  return {
    messageId: row.message_id,
    messageNumber: row.message_number,
    senderUserId: row.sender_user_id,
    body: row.body,
    createdAt: row.created_at,
  };
}

function mergeMessages(
  current: MemberMessage[],
  incoming: MemberMessage[],
): MemberMessage[] {
  const byId = new Map(current.map((message) => [message.messageId, message]));
  for (const message of incoming) {
    byId.set(message.messageId, message);
  }
  return [...byId.values()].sort((left, right) => {
    const leftNumber = BigInt(left.messageNumber);
    const rightNumber = BigInt(right.messageNumber);
    return leftNumber < rightNumber ? -1 : leftNumber > rightNumber ? 1 : 0;
  });
}

export default function MessageThread({
  conversationId,
  currentUserId,
  initialMessages,
  initialReadMessageNumber,
}: {
  conversationId: string;
  currentUserId: string;
  initialMessages: MemberMessage[];
  initialReadMessageNumber: string;
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [body, setBody] = useState("");
  const [accessDenied, setAccessDenied] = useState(false);
  const [pollMessage, setPollMessage] = useState("");
  const [readMessage, setReadMessage] = useState("");
  const [readCursor, setReadCursor] = useState(initialReadMessageNumber);
  const [hasEarlier, setHasEarlier] = useState(
    initialMessages.length === MESSAGE_PAGE_SIZE,
  );
  const [isLoadingEarlier, setIsLoadingEarlier] = useState(false);
  const latestMessageNumber = useRef(
    initialMessages.at(-1)?.messageNumber ?? "0",
  );
  const markedMessageNumber = useRef(initialReadMessageNumber);
  const messagesRef = useRef(messages);
  const requestIdRef = useRef<string | null>(null);
  const [sendState, sendAction, sendPending] = useActionState(
    async (
      previousState: MemberCommunicationActionState,
      formData: FormData,
    ) => {
      const requestId = requestIdRef.current ?? crypto.randomUUID();
      requestIdRef.current = requestId;
      formData.set("requestId", requestId);

      const result = await sendMemberMessageAction(previousState, formData);
      if (result.status === "success") {
        setBody("");
        requestIdRef.current = null;
      }
      return result;
    },
    INITIAL_MEMBER_COMMUNICATION_ACTION_STATE,
  );

  const markIncomingRead = useCallback(
    async (current: MemberMessage[], active: boolean) => {
      const newestIncoming = current
        .filter((message) => message.senderUserId !== currentUserId)
        .at(-1)?.messageNumber;
      if (
        !newestIncoming ||
        BigInt(newestIncoming) <= BigInt(markedMessageNumber.current)
      ) {
        return;
      }

      const formData = new FormData();
      formData.set("conversationId", conversationId);
      formData.set("messageNumber", newestIncoming);
      const result = await markMemberConversationReadAction(
        INITIAL_MEMBER_COMMUNICATION_ACTION_STATE,
        formData,
      );
      if (!active) {
        return;
      }
      if (result.status === "success") {
        markedMessageNumber.current = newestIncoming;
        setReadCursor(newestIncoming);
        setReadMessage("");
      } else {
        setReadMessage(result.message);
      }
    },
    [conversationId, currentUserId],
  );

  useEffect(() => {
    if (accessDenied) {
      return;
    }

    let active = true;
    let inFlight = false;

    const poll = async () => {
      if (
        !active ||
        inFlight ||
        document.visibilityState !== "visible"
      ) {
        return;
      }

      inFlight = true;
      try {
        const response = await fetch(
          `/api/account/messages/${encodeURIComponent(conversationId)}?after=${encodeURIComponent(latestMessageNumber.current)}`,
          {
            credentials: "same-origin",
            cache: "no-store",
          },
        );
        if (response.status === 401 || response.status === 403) {
          if (active) {
            setAccessDenied(true);
            setPollMessage("Access to this conversation is no longer available.");
          }
          return;
        }
        if (!response.ok) {
          if (active) {
            setPollMessage("New messages could not be loaded. Retrying shortly.");
          }
          return;
        }

        const payload: unknown = await response.json();
        const data =
          payload && typeof payload === "object" && !Array.isArray(payload)
            ? (payload as Record<string, unknown>)
            : null;
        const rows = data?.messages;
        if (!data || data.ok !== true || !Array.isArray(rows)) {
          if (active) {
            setPollMessage("New messages could not be loaded. Retrying shortly.");
          }
          return;
        }

        const parsed = rows.map(messageFromJson);
        if (parsed.some((message) => message === null)) {
          if (active) {
            setPollMessage("New messages could not be loaded. Retrying shortly.");
          }
          return;
        }

        if (active) {
          const next = mergeMessages(
            messagesRef.current,
            parsed as MemberMessage[],
          );
          messagesRef.current = next;
          setMessages(next);
          const newest = next.at(-1)?.messageNumber ?? "0";
          latestMessageNumber.current = newest;
          setPollMessage("");
          await markIncomingRead(next, active);
        }
      } catch {
        if (active) {
          setPollMessage("New messages could not be loaded. Retrying shortly.");
        }
      } finally {
        inFlight = false;
      }
    };

    void poll();
    const interval = window.setInterval(() => void poll(), POLL_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void poll();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [accessDenied, conversationId, markIncomingRead]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  async function loadEarlierMessages() {
    const firstMessageNumber = messagesRef.current[0]?.messageNumber;
    if (!firstMessageNumber || isLoadingEarlier) {
      return;
    }

    setIsLoadingEarlier(true);
    setPollMessage("");
    try {
      const response = await fetch(
        `/api/account/messages/${encodeURIComponent(conversationId)}?before=${encodeURIComponent(firstMessageNumber)}`,
        {
          credentials: "same-origin",
          cache: "no-store",
        },
      );
      if (response.status === 401 || response.status === 403) {
        setAccessDenied(true);
        setPollMessage("Access to this conversation is no longer available.");
        return;
      }
      if (!response.ok) {
        setPollMessage("Earlier messages could not be loaded.");
        return;
      }
      const payload: unknown = await response.json();
      const data =
        payload && typeof payload === "object" && !Array.isArray(payload)
          ? (payload as Record<string, unknown>)
          : null;
      const rows = data?.messages;
      if (!data || data.ok !== true || !Array.isArray(rows)) {
        setPollMessage("Earlier messages could not be loaded.");
        return;
      }
      const parsed = rows.map(messageFromJson);
      if (parsed.some((message) => message === null)) {
        setPollMessage("Earlier messages could not be loaded.");
        return;
      }
      const next = mergeMessages(
        messagesRef.current,
        parsed as MemberMessage[],
      );
      messagesRef.current = next;
      setMessages(next);
      setHasEarlier(parsed.length === MESSAGE_PAGE_SIZE);
    } catch {
      setPollMessage("Earlier messages could not be loaded.");
    } finally {
      setIsLoadingEarlier(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[#e7e1d6] bg-white p-4 shadow-sm sm:p-6">
      {hasEarlier && (
        <button
          className="min-h-10 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-60"
          disabled={isLoadingEarlier || accessDenied}
          onClick={() => void loadEarlierMessages()}
          type="button"
        >
          {isLoadingEarlier ? "Loading..." : "Load earlier messages"}
        </button>
      )}

      {messages.length === 0 ? (
        <p className="rounded-lg bg-[#f8f6f1] p-4 text-sm text-slate-600">
          No messages yet. Send a message to begin the conversation.
        </p>
      ) : (
        <ol aria-label="Conversation messages" className="space-y-3">
          {messages.map((message) => {
            const ownMessage = message.senderUserId === currentUserId;
            return (
              <li
                className={`max-w-[90%] rounded-xl p-3 ${
                  ownMessage
                    ? "ml-auto bg-[#18314f] text-white"
                    : "bg-[#f1eee7] text-[#18314f]"
                }`}
                key={message.messageId}
              >
                <p className="whitespace-pre-wrap break-words text-sm">
                  {message.body}
                </p>
                <p className="mt-2 text-right text-xs opacity-75">
                  <time dateTime={message.createdAt}>
                    {new Date(message.createdAt).toLocaleString()}
                  </time>
                  {ownMessage &&
                    BigInt(message.messageNumber) <=
                      BigInt(readCursor) &&
                    " · Read"}
                </p>
              </li>
            );
          })}
        </ol>
      )}

      {(pollMessage || readMessage) && (
        <p className="text-sm text-amber-800" role="status">
          {accessDenied
            ? pollMessage
            : pollMessage || readMessage}
        </p>
      )}

      <form action={sendAction} className="space-y-2 border-t border-[#e7e1d6] pt-4">
        <input name="conversationId" type="hidden" value={conversationId} />
        <label className="block text-sm font-semibold" htmlFor="message-body">
          Message
        </label>
        <textarea
          autoComplete="off"
          className="min-h-28 w-full rounded-lg border border-slate-300 p-3 text-sm"
          id="message-body"
          maxLength={2000}
          name="body"
          onChange={(event) => setBody(event.target.value)}
          required
          value={body}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">{body.length}/2,000 characters</p>
          <button
            className="min-h-10 rounded-lg bg-[#18314f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            disabled={
              sendPending ||
              accessDenied ||
              body.trim().length === 0 ||
              body.length > 2000
            }
            type="submit"
          >
            {sendPending ? "Sending..." : "Send message"}
          </button>
        </div>
        {sendState.message && (
          <p
            aria-live="polite"
            className={
              sendState.status === "error"
                ? "text-sm text-red-700"
                : "text-sm text-slate-600"
            }
            role={sendState.status === "error" ? "alert" : "status"}
          >
            {sendState.message}
          </p>
        )}
      </form>
    </section>
  );
}
