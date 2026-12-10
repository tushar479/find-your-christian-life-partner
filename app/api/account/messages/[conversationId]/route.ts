import { getMemberDashboardAccess } from "@/lib/member/dashboard";
import { parseMemberMessages } from "@/lib/member/communications";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MESSAGE_NUMBER_PATTERN = /^(0|[1-9][0-9]*)$/;

function jsonResponse(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      Pragma: "no-cache",
      Vary: "Cookie",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ conversationId: string }> },
) {
  let access: Awaited<ReturnType<typeof getMemberDashboardAccess>>;
  try {
    access = await getMemberDashboardAccess();
  } catch {
    console.error("Member message authorization could not be verified.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  if (access.status === "unauthenticated") {
    return jsonResponse({ ok: false, code: "unauthenticated" }, 401);
  }
  if (access.status === "email-unconfirmed") {
    return jsonResponse({ ok: false, code: "forbidden" }, 403);
  }
  if (access.status !== "member") {
    return jsonResponse({ ok: false, code: "forbidden" }, 403);
  }

  const { conversationId } = await context.params;
  if (!UUID_PATTERN.test(conversationId)) {
    return jsonResponse({ ok: false, code: "not_found" }, 404);
  }

  const url = new URL(request.url);
  const before = url.searchParams.get("before");
  const after = url.searchParams.get("after");
  if (
    (before !== null && after !== null) ||
    (before !== null &&
      (!MESSAGE_NUMBER_PATTERN.test(before) || before === "0")) ||
    (after !== null && !MESSAGE_NUMBER_PATTERN.test(after))
  ) {
    return jsonResponse({ ok: false, code: "invalid_cursor" }, 400);
  }

  try {
    const { data, error } = await access.supabase.rpc("list_member_messages", {
      p_conversation_id: conversationId,
      p_before_message_number: before,
      p_after_message_number: after,
      p_limit: 50,
    });
    if (error) {
      if (error.code === "42501") {
        return jsonResponse({ ok: false, code: "forbidden" }, 403);
      }
      if (error.code === "22023") {
        return jsonResponse({ ok: false, code: "invalid_cursor" }, 400);
      }
      console.error("Member message polling failed.", { code: error.code });
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }

    const parsed = parseMemberMessages(data);
    if (!parsed) {
      console.error("Member message route received invalid RPC data.");
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }

    return jsonResponse(
      {
        ok: true,
        messages: parsed.map((message) => ({
          message_id: message.messageId,
          message_number: message.messageNumber,
          sender_user_id: message.senderUserId,
          body: message.body,
          created_at: message.createdAt,
        })),
      },
      200,
    );
  } catch {
    console.error("Member message polling failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }
}
