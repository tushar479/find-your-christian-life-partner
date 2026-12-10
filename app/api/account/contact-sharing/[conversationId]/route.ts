import { getMemberDashboardAccess } from "@/lib/member/dashboard";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseContacts(
  value: unknown,
): Array<{ type: "email" | "phone"; value: string }> | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const contacts: Array<{ type: "email" | "phone"; value: string }> = [];
  for (const row of value) {
    if (
      !isRecord(row) ||
      (row.contact_type !== "email" && row.contact_type !== "phone") ||
      typeof row.contact_value !== "string" ||
      row.contact_value.length === 0 ||
      row.contact_value.length > 320
    ) {
      return null;
    }
    contacts.push({
      type: row.contact_type,
      value: row.contact_value,
    });
  }

  return contacts;
}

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
  _request: Request,
  context: { params: Promise<{ conversationId: string }> },
) {
  let access: Awaited<ReturnType<typeof getMemberDashboardAccess>>;
  try {
    access = await getMemberDashboardAccess();
  } catch {
    console.error("Contact-sharing authorization could not be verified.");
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

  try {
    const { data, error } = await access.supabase.rpc(
      "get_member_shared_contacts",
      { p_conversation_id: conversationId },
    );
    if (error) {
      if (error.code === "42501") {
        return jsonResponse({ ok: false, code: "forbidden" }, 403);
      }
      console.error("Shared contact lookup failed.", { code: error.code });
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }

    const contacts = parseContacts(data);
    if (!contacts) {
      console.error("Shared contact RPC returned invalid fields.");
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }

    return jsonResponse(
      {
        ok: true,
        contacts,
      },
      200,
    );
  } catch {
    console.error("Shared contact lookup failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }
}
